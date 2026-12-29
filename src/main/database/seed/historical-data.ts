import { getDb } from '../connection';

// Damodaran dataset: S&P 500 returns, 10-year T-bond returns, CPI — 1928 to 2024
// Source: Damodaran Online, NYU Stern. Vintage aligned to the extract in
// MonteCarlo.xlsx (Dec 2026 reconciliation); migration 004 refreshes existing
// databases to this series (the old seed no-opped when rows were present).
const HISTORICAL_DATA: Array<{ year: number; equity_return: number; bond_return: number; cpi: number }> = [
  { year: 1928, equity_return: 0.4381, bond_return: 0.0084, cpi: -0.0116 },
  { year: 1929, equity_return: -0.083, bond_return: 0.042, cpi: 0.0058 },
  { year: 1930, equity_return: -0.2512, bond_return: 0.0454, cpi: -0.064 },
  { year: 1931, equity_return: -0.4384, bond_return: -0.0256, cpi: -0.0932 },
  { year: 1932, equity_return: -0.0864, bond_return: 0.0879, cpi: -0.1027 },
  { year: 1933, equity_return: 0.4998, bond_return: 0.0107, cpi: 0.0076 },
  { year: 1934, equity_return: -0.0119, bond_return: 0.1003, cpi: 0.0203 },
  { year: 1935, equity_return: 0.4674, bond_return: 0.0498, cpi: 0.0299 },
  { year: 1936, equity_return: 0.3392, bond_return: 0.0751, cpi: 0.0121 },
  { year: 1937, equity_return: -0.3534, bond_return: 0.0064, cpi: 0.031 },
  { year: 1938, equity_return: 0.2928, bond_return: 0.0558, cpi: -0.0278 },
  { year: 1939, equity_return: -0.011, bond_return: 0.0559, cpi: 0 },
  { year: 1940, equity_return: -0.0978, bond_return: 0.0603, cpi: 0.0096 },
  { year: 1941, equity_return: -0.1159, bond_return: 0.0093, cpi: 0.0972 },
  { year: 1942, equity_return: 0.2034, bond_return: 0.0322, cpi: 0.0929 },
  { year: 1943, equity_return: 0.259, bond_return: 0.0208, cpi: 0.0316 },
  { year: 1944, equity_return: 0.1975, bond_return: 0.0281, cpi: 0.0211 },
  { year: 1945, equity_return: 0.3644, bond_return: 0.1073, cpi: 0.0233 },
  { year: 1946, equity_return: -0.0807, bond_return: -0.001, cpi: 0.1828 },
  { year: 1947, equity_return: 0.0571, bond_return: -0.0025, cpi: 0.0871 },
  { year: 1948, equity_return: 0.055, bond_return: 0.034, cpi: 0.0271 },
  { year: 1949, equity_return: 0.1879, bond_return: 0.0645, cpi: -0.018 },
  { year: 1950, equity_return: 0.3171, bond_return: 0.0006, cpi: 0.0579 },
  { year: 1951, equity_return: 0.2402, bond_return: -0.0394, cpi: 0.0587 },
  { year: 1952, equity_return: 0.1837, bond_return: 0.0116, cpi: 0.0088 },
  { year: 1953, equity_return: -0.0099, bond_return: 0.0363, cpi: 0.0062 },
  { year: 1954, equity_return: 0.5256, bond_return: 0.0713, cpi: -0.005 },
  { year: 1955, equity_return: 0.326, bond_return: -0.013, cpi: 0.0037 },
  { year: 1956, equity_return: 0.0744, bond_return: -0.039, cpi: 0.0286 },
  { year: 1957, equity_return: -0.1046, bond_return: 0.0745, cpi: 0.0302 },
  { year: 1958, equity_return: 0.4372, bond_return: -0.061, cpi: 0.0176 },
  { year: 1959, equity_return: 0.1206, bond_return: -0.0226, cpi: 0.015 },
  { year: 1960, equity_return: 0.0047, bond_return: 0.1369, cpi: 0.0148 },
  { year: 1961, equity_return: 0.2689, bond_return: 0.0097, cpi: 0.0067 },
  { year: 1962, equity_return: -0.0873, bond_return: 0.069, cpi: 0.0122 },
  { year: 1963, equity_return: 0.228, bond_return: 0.0121, cpi: 0.0165 },
  { year: 1964, equity_return: 0.1648, bond_return: 0.0351, cpi: 0.0119 },
  { year: 1965, equity_return: 0.1245, bond_return: 0.0071, cpi: 0.0192 },
  { year: 1966, equity_return: -0.1006, bond_return: 0.0365, cpi: 0.0335 },
  { year: 1967, equity_return: 0.2398, bond_return: -0.0919, cpi: 0.0304 },
  { year: 1968, equity_return: 0.1106, bond_return: -0.0026, cpi: 0.0472 },
  { year: 1969, equity_return: -0.085, bond_return: -0.0508, cpi: 0.0611 },
  { year: 1970, equity_return: 0.0401, bond_return: 0.1675, cpi: 0.0549 },
  { year: 1971, equity_return: 0.1431, bond_return: 0.1324, cpi: 0.0336 },
  { year: 1972, equity_return: 0.1898, bond_return: 0.0568, cpi: 0.0341 },
  { year: 1973, equity_return: -0.1466, bond_return: -0.0111, cpi: 0.088 },
  { year: 1974, equity_return: -0.2647, bond_return: 0.0435, cpi: 0.122 },
  { year: 1975, equity_return: 0.372, bond_return: 0.0919, cpi: 0.0701 },
  { year: 1976, equity_return: 0.2384, bond_return: 0.1675, cpi: 0.0477 },
  { year: 1977, equity_return: -0.0718, bond_return: -0.0069, cpi: 0.0677 },
  { year: 1978, equity_return: 0.0656, bond_return: -0.0116, cpi: 0.0903 },
  { year: 1979, equity_return: 0.1844, bond_return: -0.0122, cpi: 0.1331 },
  { year: 1980, equity_return: 0.3242, bond_return: -0.0395, cpi: 0.124 },
  { year: 1981, equity_return: -0.0491, bond_return: 0.0186, cpi: 0.0894 },
  { year: 1982, equity_return: 0.2141, bond_return: 0.4036, cpi: 0.0387 },
  { year: 1983, equity_return: 0.2251, bond_return: 0.0068, cpi: 0.038 },
  { year: 1984, equity_return: 0.0627, bond_return: 0.1543, cpi: 0.0395 },
  { year: 1985, equity_return: 0.3216, bond_return: 0.3097, cpi: 0.0377 },
  { year: 1986, equity_return: 0.1847, bond_return: 0.2453, cpi: 0.0113 },
  { year: 1987, equity_return: 0.0581, bond_return: -0.0296, cpi: 0.0441 },
  { year: 1988, equity_return: 0.1681, bond_return: 0.0967, cpi: 0.0442 },
  { year: 1989, equity_return: 0.3149, bond_return: 0.1801, cpi: 0.0465 },
  { year: 1990, equity_return: -0.0317, bond_return: 0.0618, cpi: 0.0611 },
  { year: 1991, equity_return: 0.3047, bond_return: 0.193, cpi: 0.0306 },
  { year: 1992, equity_return: 0.0762, bond_return: 0.0814, cpi: 0.029 },
  { year: 1993, equity_return: 0.1008, bond_return: 0.1821, cpi: 0.0275 },
  { year: 1994, equity_return: 0.0132, bond_return: -0.0777, cpi: 0.0267 },
  { year: 1995, equity_return: 0.3758, bond_return: 0.3167, cpi: 0.0254 },
  { year: 1996, equity_return: 0.2296, bond_return: 0.0135, cpi: 0.0332 },
  { year: 1997, equity_return: 0.3336, bond_return: 0.0995, cpi: 0.017 },
  { year: 1998, equity_return: 0.2858, bond_return: 0.1492, cpi: 0.0161 },
  { year: 1999, equity_return: 0.2104, bond_return: -0.0825, cpi: 0.0268 },
  { year: 2000, equity_return: -0.091, bond_return: 0.1666, cpi: 0.0339 },
  { year: 2001, equity_return: -0.1189, bond_return: 0.0357, cpi: 0.0155 },
  { year: 2002, equity_return: -0.221, bond_return: 0.1759, cpi: 0.0238 },
  { year: 2003, equity_return: 0.2889, bond_return: 0.0138, cpi: 0.0188 },
  { year: 2004, equity_return: 0.1088, bond_return: 0.0449, cpi: 0.0326 },
  { year: 2005, equity_return: 0.0491, bond_return: 0.0287, cpi: 0.0342 },
  { year: 2006, equity_return: 0.1579, bond_return: 0.0196, cpi: 0.0254 },
  { year: 2007, equity_return: 0.0549, bond_return: 0.1021, cpi: 0.0408 },
  { year: 2008, equity_return: -0.37, bond_return: 0.201, cpi: 0.0009 },
  { year: 2009, equity_return: 0.2646, bond_return: -0.1112, cpi: 0.0272 },
  { year: 2010, equity_return: 0.1506, bond_return: 0.082, cpi: 0.0149 },
  { year: 2011, equity_return: 0.0211, bond_return: 0.1604, cpi: 0.0296 },
  { year: 2012, equity_return: 0.16, bond_return: 0.0297, cpi: 0.0174 },
  { year: 2013, equity_return: 0.3239, bond_return: -0.0917, cpi: 0.015 },
  { year: 2014, equity_return: 0.1369, bond_return: 0.1075, cpi: 0.0076 },
  { year: 2015, equity_return: 0.0138, bond_return: 0.0127, cpi: 0.0073 },
  { year: 2016, equity_return: 0.1196, bond_return: 0.0069, cpi: 0.0207 },
  { year: 2017, equity_return: 0.2183, bond_return: 0.0093, cpi: 0.0211 },
  { year: 2018, equity_return: -0.0438, bond_return: 0.0058, cpi: 0.0191 },
  { year: 2019, equity_return: 0.3149, bond_return: 0.0978, cpi: 0.0231 },
  { year: 2020, equity_return: 0.184, bond_return: 0.114, cpi: 0.0124 },
  { year: 2021, equity_return: 0.2871, bond_return: -0.0418, cpi: 0.07 },
  { year: 2022, equity_return: -0.1811, bond_return: -0.1722, cpi: 0.065 },
  { year: 2023, equity_return: 0.2624, bond_return: 0.0391, cpi: 0.034 },
  { year: 2024, equity_return: 0.2488, bond_return: -0.0172, cpi: 0.029 },
];

export function seedHistoricalData(): void {
  const db = getDb();
  const result = db.prepare('SELECT COUNT(*) as n FROM historical_data').get() as { n: number };
  if (result.n > 0) return;

  const insert = db.prepare(
    'INSERT OR IGNORE INTO historical_data (year, equity_return, bond_return, cpi) VALUES (?, ?, ?, ?)'
  );
  const insertMany = db.transaction(() => {
    for (const row of HISTORICAL_DATA) {
      insert.run(row.year, row.equity_return, row.bond_return, row.cpi);
    }
  });
  insertMany();
}

/**
 * Force-refresh the reference series (used by migration 004). Deletes any
 * existing rows first so stale-vintage years are replaced, not merged. This
 * is reference data with no editing UI — overwriting is the intent.
 */
export function refreshHistoricalData(): void {
  const db = getDb();
  const insert = db.prepare(
    'INSERT INTO historical_data (year, equity_return, bond_return, cpi) VALUES (?, ?, ?, ?)'
  );
  const refresh = db.transaction(() => {
    db.prepare('DELETE FROM historical_data').run();
    for (const row of HISTORICAL_DATA) {
      insert.run(row.year, row.equity_return, row.bond_return, row.cpi);
    }
  });
  refresh();
}
