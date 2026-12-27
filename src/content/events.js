/**
 * What was in the news. `day` is the first session that could react, `sign` is the board beside the track.
 * The moves shown on the page are worked out from the data, never typed in here.
 */
export const EVENTS = [
  { day: '2026-03-02', sign: 'War In Iran', title: 'The First Session After War Begins', text: 'The US and Israel struck Iran over the weekend. Days later the Strait of Hormuz, the route for about a fifth of the world’s oil, was shut.', source: 'PBS', url: 'https://www.pbs.org/newshour/world/u-s-and-israel-launch-a-major-attack-on-iran-trump-says-supreme-leader-khamenei-killed' },
  { day: '2026-03-31', sign: 'Peace Hopes', title: 'Hopes For An End To The War', text: 'One day after the low of the year, reports said both sides might be willing to stop.', source: 'CNBC', url: 'https://www.cnbc.com/2026/03/30/stock-market-today-live-updates.html' },
  { day: '2026-04-08', sign: 'Ceasefire', title: 'A Ceasefire, And Oil Sinks', text: 'A two-week truce was announced the evening before. Oil had one of its biggest one-day falls.', source: 'PBS', url: 'https://www.pbs.org/newshour/economy/oil-plunges-below-95-as-dow-surges-1100-following-iran-ceasefire-deal' },
  { day: '2026-04-15', sign: 'New Record', title: 'Back To A Record', text: 'The S&P 500 closed above 7,000 and passed its January high.', source: 'AP, WTOP', url: 'https://wtop.com/news/2026/04/how-major-us-stock-indexes-fared-wednesday-4-15-2026/' },
  { day: '2026-04-30', sign: '$725 Billion', title: 'AI Spending Plans Reach $725 Billion', text: 'That is what Amazon, Microsoft, Alphabet and Meta together planned to spend in 2026, counted after their earnings.', source: 'Yahoo Finance', url: 'https://finance.yahoo.com/markets/article/magnificent-7-earnings-rush-reveals-ai-spending-surge-with-hyperscaler-capex-set-to-reach-725-billion-in-2026-224901707.html' },
  { day: '2026-06-05', sign: 'Tech Drops', title: 'Tech Has A Bad Day', text: 'Chip stocks led the fall after Broadcom’s earnings, and a strong jobs report raised worries about interest rates.', source: 'Nasdaq, Barchart', url: 'https://www.nasdaq.com/articles/stocks-tumble-tech-weakness-and-fed-rate-hike-speculation' },
  { day: '2026-09-16', sign: 'Fed Raises', title: 'The Fed Raises Rates', text: 'Its first increase of the year took the range to 3.75% to 4.00%.', source: 'Federal Reserve', url: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20260916a.htm' },
  { day: '2026-10-06', sign: 'The Top', title: 'The Highest Close Of The Year', text: 'The S&P 500 and Nvidia, its biggest company, both closed at records.', source: 'AP, WTOP', url: 'https://wtop.com/national/2026/10/how-major-us-stock-indexes-fared-tuesday-10-6-2026/' },
  { day: '2026-10-22', sign: 'Tracks Cross', title: 'Equal Weight Takes The Lead', text: 'The giants were falling while most other companies were not. From here to December 24, equal weight stayed in front.', source: null, url: null },
  { day: '2026-11-05', sign: 'AI Selloff', title: 'The Worst Day Since April 2025', text: 'Chip makers and other AI stocks led the fall.', source: 'The Motley Fool', url: 'https://www.fool.com/investing/2026/11/13/sp-500-experienced-worst-day-since-2025-why-investors-not-worry/' },
  { day: '2026-11-20', sign: 'Correction', title: 'More Than 10% Off The Top', text: 'A second wave of AI selling came a day after Anthropic’s first day as a public company.', source: 'NPR, STLPR', url: 'https://www.stlpr.org/npr/2026-11-20/s-p-500-sinks-3-7-and-the-nasdaq-composite-goes-negative-for-the-year' },
  { day: '2026-11-23', sign: 'Nvidia Jumps', title: 'Nvidia Gains 31% In A Day', text: 'Its board brought back the chief executive, who had resigned eleven days earlier.', source: 'CNBC', url: 'https://www.cnbc.com/2026/11/23/nvidia-jensen-huang-ceo.html' },
  { day: '2026-12-10', sign: 'Fed Again', title: 'The Day After A Second Increase', text: 'The Fed raised rates again the afternoon before, and inflation worries hit nearly everything.', source: 'AP, WTOP', url: 'https://wtop.com/world/2026/12/asian-stocks-climb-and-us-futures-fall-after-the-fed-hikes-rates/' },
  { day: '2026-12-15', sign: 'The Fall Ends', title: 'The Bottom Of The Fall', text: 'The S&P 500 was close to where it began the year. Equal weight was still well up.', source: 'UPI', url: 'https://www.upi.com/Top_News/US/2026/12/15/stock-market-dow-jones-AI/8891797373579' },
  { day: '2026-12-17', sign: 'Rebound', title: 'AI Stocks Lead The Way Back', text: 'Nvidia jumped almost 12% and the index had its second-best day of the year.', source: 'AP, ADN', url: 'https://www.adn.com/business-economy/2026/12/17/sp-500-rallies-2-as-nvidia-and-other-ai-stocks-lead-wall-street-higher-again/' },
];

/** The stretches the year splits into, each between two closes. */
export const PERIODS = [
  { id: 'year', name: 'Whole Year', from: '2025-12-31', to: '2026-12-24' },
  { id: 'drop', name: 'Spring Drop', from: '2026-01-27', to: '2026-03-30' },
  { id: 'climb', name: 'The Climb', from: '2026-03-30', to: '2026-10-06' },
  { id: 'fall', name: 'The Fall', from: '2026-10-06', to: '2026-12-15' },
  { id: 'rebound', name: 'Rebound', from: '2026-12-15', to: '2026-12-24' },
];
