export interface WorldKnowledgeCard {
  id: string;
  kind: 'encyclopedia' | 'weather' | 'country' | 'currency';
  title: string;
  subtitle: string;
  summary: string;
  metrics: { label: string; value: string }[];
  sourceName: string;
  sourceUrl: string;
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 4500): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'RoboAssistant/1.0',
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchWikipedia(query: string): Promise<WorldKnowledgeCard[]> {
  const q = query.trim();
  if (!q) return [];

  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    q
  )}&srlimit=3&utf8=&format=json&origin=*`;

  const searchData = await fetchJsonWithTimeout<{
    query?: { search?: { title: string; snippet: string }[] };
  }>(searchUrl);

  const hits = searchData.query?.search ?? [];
  if (hits.length === 0) return [];

  const summaries = await Promise.all(
    hits.slice(0, 3).map(async (hit) => {
      try {
        const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          hit.title.replace(/ /g, '_')
        )}`;
        const page = await fetchJsonWithTimeout<{
          title: string;
          description?: string;
          extract?: string;
          content_urls?: { desktop?: { page?: string } };
        }>(sumUrl);

        return {
          id: `wiki_${hit.title}`,
          kind: 'encyclopedia' as const,
          title: page.title || hit.title,
          subtitle: page.description || 'Wikipedia Encyclopedia',
          summary: page.extract || hit.snippet.replace(/<[^>]+>/g, ''),
          metrics: [],
          sourceName: 'Wikipedia (Free Public API)',
          sourceUrl:
            page.content_urls?.desktop?.page ||
            `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
        };
      } catch {
        return {
          id: `wiki_${hit.title}`,
          kind: 'encyclopedia' as const,
          title: hit.title,
          subtitle: 'Wikipedia Search Result',
          summary: hit.snippet.replace(/<[^>]+>/g, ''),
          metrics: [],
          sourceName: 'Wikipedia (Free Public API)',
          sourceUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/ /g, '_'))}`,
        };
      }
    })
  );

  return summaries;
}

function describeWmoCode(code: number): string {
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy';
  if (code <= 48) return 'Foggy';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow';
  if (code <= 82) return 'Rain showers';
  if (code <= 99) return 'Thunderstorm';
  return 'Variable conditions';
}

export async function lookupWorldWeather(city: string): Promise<WorldKnowledgeCard | null> {
  const q = city.trim();
  if (!q) return null;

  const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    q
  )}&count=1&language=en&format=json`;
  const geo = await fetchJsonWithTimeout<{
    results?: {
      name: string;
      country?: string;
      admin1?: string;
      latitude: number;
      longitude: number;
      timezone?: string;
    }[];
  }>(geoUrl);

  const place = geo.results?.[0];
  if (!place) return null;

  const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code&temperature_unit=celsius&wind_speed_unit=kmh`;
  const wx = await fetchJsonWithTimeout<{
    current?: {
      temperature_2m: number;
      apparent_temperature: number;
      relative_humidity_2m: number;
      wind_speed_10m: number;
      weather_code: number;
    };
  }>(wxUrl);

  const cur = wx.current;
  if (!cur) return null;

  const tempF = ((cur.temperature_2m * 9) / 5 + 32).toFixed(1);
  const condition = describeWmoCode(cur.weather_code);
  const locationLabel = [place.name, place.admin1, place.country].filter(Boolean).join(', ');

  return {
    id: `wx_${place.name}`,
    kind: 'weather',
    title: `Weather in ${place.name}`,
    subtitle: locationLabel,
    summary: `Currently ${condition.toLowerCase()} at ${cur.temperature_2m}°C (${tempF}°F), feels like ${cur.apparent_temperature}°C with ${cur.relative_humidity_2m}% humidity and ${cur.wind_speed_10m} km/h wind.`,
    metrics: [
      { label: 'Temperature', value: `${cur.temperature_2m}°C / ${tempF}°F` },
      { label: 'Condition', value: condition },
      { label: 'Humidity', value: `${cur.relative_humidity_2m}%` },
      { label: 'Wind', value: `${cur.wind_speed_10m} km/h` },
    ],
    sourceName: 'Open-Meteo (Free Weather API)',
    sourceUrl: 'https://open-meteo.com/',
  };
}

export async function lookupCountryInfo(countryName: string): Promise<WorldKnowledgeCard | null> {
  const q = countryName.trim();
  if (!q) return null;

  const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(q)}?fields=name,capital,population,region,subregion,languages,currencies,area`;
  const data = await fetchJsonWithTimeout<
    {
      name?: { common?: string; official?: string };
      capital?: string[];
      population?: number;
      region?: string;
      subregion?: string;
      languages?: Record<string, string>;
      currencies?: Record<string, { name: string; symbol?: string }>;
      area?: number;
    }[]
  >(url);

  const c = data?.[0];
  if (!c) return null;

  const name = c.name?.common || q;
  const capital = c.capital?.[0] || 'N/A';
  const pop = typeof c.population === 'number' ? c.population.toLocaleString('en-US') : 'N/A';
  const langs = c.languages ? Object.values(c.languages).slice(0, 4).join(', ') : 'N/A';
  const curList = c.currencies
    ? Object.entries(c.currencies)
        .map(([code, info]) => `${info.name} (${code})`)
        .join(', ')
    : 'N/A';

  return {
    id: `country_${name}`,
    kind: 'country',
    title: name,
    subtitle: [c.subregion || c.region, c.name?.official].filter(Boolean).join(' · '),
    summary: `${name} is located in ${c.subregion || c.region || 'the world'} with its capital at ${capital}. Population is approximately ${pop}, speaking ${langs}.`,
    metrics: [
      { label: 'Capital', value: capital },
      { label: 'Population', value: pop },
      { label: 'Languages', value: langs },
      { label: 'Currency', value: curList },
    ],
    sourceName: 'REST Countries (Free Public API)',
    sourceUrl: 'https://restcountries.com/',
  };
}

export async function lookupCurrencyRates(baseCurrency = 'USD'): Promise<WorldKnowledgeCard | null> {
  const base = baseCurrency.trim().toUpperCase().replace(/[^A-Z]/g, '').slice(0, 3) || 'USD';
  const url = `https://open.er-api.com/v6/latest/${encodeURIComponent(base)}`;
  const data = await fetchJsonWithTimeout<{
    result?: string;
    base_code?: string;
    rates?: Record<string, number>;
    time_last_update_utc?: string;
  }>(url);

  if (data.result !== 'success' || !data.rates) return null;

  const majors = ['USD', 'EUR', 'GBP', 'INR', 'JPY', 'CAD', 'AUD', 'CNY'].filter(
    (code) => code !== base && typeof data.rates?.[code] === 'number'
  );

  return {
    id: `fx_${base}`,
    kind: 'currency',
    title: `Exchange Rates (${base})`,
    subtitle: `Live reference rates · ${data.time_last_update_utc || 'Updated daily'}`,
    summary: `1 ${base} equals ${majors
      .slice(0, 4)
      .map((code) => `${data.rates![code].toFixed(2)} ${code}`)
      .join(', ')}.`,
    metrics: majors.slice(0, 6).map((code) => ({
      label: `1 ${base} → ${code}`,
      value: data.rates![code].toFixed(3),
    })),
    sourceName: 'ExchangeRate-API Open Access',
    sourceUrl: 'https://www.exchangerate-api.com/',
  };
}

export async function searchWorldwideFreeApis(query: string): Promise<WorldKnowledgeCard[]> {
  const q = query.trim();
  if (!q) return [];

  const lower = q.toLowerCase();
  const tasks: Promise<WorldKnowledgeCard[] | WorldKnowledgeCard | null>[] = [
    searchWikipedia(q).catch(() => []),
  ];

  // Detect weather intent (e.g. "weather in Tokyo", "Tokyo weather", "temperature Paris")
  const wxMatch = /(?:weather(?:\s+in|\s+for)?\s+([a-zA-Z\s,]+)|^([a-zA-Z\s]+)\s+weather$)/i.exec(q);
  if (wxMatch) {
    const city = (wxMatch[1] || wxMatch[2] || '').trim();
    if (city) tasks.unshift(lookupWorldWeather(city).catch(() => null));
  } else if (q.split(/\s+/).length <= 3) {
    // Also opportunistically check country info for short entity queries
    tasks.push(lookupCountryInfo(q).catch(() => null));
  }

  // Detect currency intent
  if (/\b(currency|exchange rate|usd|eur|inr|gbp|jpy)\b/i.test(lower)) {
    const codeMatch = /\b(USD|EUR|GBP|INR|JPY|CAD|AUD|CHF|CNY)\b/i.exec(q);
    tasks.unshift(lookupCurrencyRates(codeMatch ? codeMatch[1] : 'USD').catch(() => null));
  }

  const settled = await Promise.all(tasks);
  const cards: WorldKnowledgeCard[] = [];
  for (const item of settled) {
    if (!item) continue;
    if (Array.isArray(item)) {
      cards.push(...item);
    } else {
      cards.push(item);
    }
  }
  return cards;
}
