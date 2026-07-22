import { Bidder, Bid, AuctionItem, BotStrategy, BidStats, AuctionRound } from '../types';

export const BOT_NAMES = [
  'PennyPincher', 'LowballPro', 'LoneRanger', 'SniperBot', 'DoubleTrouble',
  'LuckyCents', 'ZeroHero', 'AlphaBidder', 'BargainHunter', 'SmartCents',
  'ThriftyGamer', 'PriceSlasher', 'FrugalFred', 'DimeDropper', 'CentSational',
  'NickleNack', 'BidMaster', 'Uniqueness', 'GigaBid', 'MicroTrader',
  'SoloStrikr', 'BidWiz', 'CoinCollector', 'PocketChange', 'ValueKing'
];

export const AVATAR_COLORS = [
  'bg-red-500', 'bg-orange-500', 'bg-amber-500', 'bg-yellow-500',
  'bg-green-500', 'bg-emerald-500', 'bg-teal-500', 'bg-cyan-500',
  'bg-sky-500', 'bg-blue-500', 'bg-indigo-500', 'bg-violet-500',
  'bg-purple-500', 'bg-fuchsia-500', 'bg-pink-500', 'bg-rose-500'
];

export const AUCTION_ITEMS: AuctionItem[] = [
  {
    id: '1',
    name: 'Mythic Golden Apple',
    value: 120,
    image: 'Apple',
    description: 'A glowing, solid gold apple forged by legendary artisans. Rumored to grant good luck.'
  },
  {
    id: '2',
    name: 'Retro Arcade Cabinet',
    value: 350,
    image: 'Gamepad2',
    description: 'Fully restored 1980s style mini-arcade running classic pixel-art games.'
  },
  {
    id: '3',
    name: 'Cyberpunk Neon Watch',
    value: 180,
    image: 'Watch',
    description: 'Limited edition holographic watch with real-time carbon-nanotube display.'
  },
  {
    id: '4',
    name: 'Nebula Coffee Grinder',
    value: 85,
    image: 'Coffee',
    description: 'Precision burr grinder that utilizes anti-static titanium alloys.'
  },
  {
    id: '5',
    name: 'Mystery Crystal Prism',
    value: 50,
    image: 'Gem',
    description: 'A beautiful faceted optical prism that refracts light into stunning celestial patterns.'
  }
];

export const BOT_STRATEGIES: { type: BotStrategy; name: string; description: string }[] = [
  {
    type: 'low-focus',
    name: 'Ultra Low Focus',
    description: 'Concentrates bids heavily near the absolute minimum ($0.01 - $0.15).'
  },
  {
    type: 'random',
    name: 'Uniform Random',
    description: 'Places bids completely at random across the standard budget range.'
  },
  {
    type: 'spread',
    name: 'Tactical Spread',
    description: 'Spreads multiple bids evenly to cover strategic intervals (e.g. increments of $0.10).'
  },
  {
    type: 'clumped',
    name: 'Psychological Clumper',
    description: 'Bids around popular or "lucky" numbers ($0.07, $0.99, $1.11, $0.50).'
  },
  {
    type: 'fibonacci',
    name: 'Fibonacci Sequence',
    description: 'Strictly bids on cents matching the Fibonacci sequence (1¢, 2¢, 3¢, 5¢, 8¢, 13¢, 21¢, 34¢, 55¢, 89¢).'
  }
];

// Helper to generate a random number of cents
function getRandomCents(min: number, max: number): number {
  const minCents = Math.round(min * 100);
  const maxCents = Math.round(max * 100);
  const cents = Math.floor(Math.random() * (maxCents - minCents + 1)) + minCents;
  return Number((cents / 100).toFixed(2));
}

// Generate bot bidders
export function generateBots(count: number): Bidder[] {
  const bots: Bidder[] = [];
  const strategies: BotStrategy[] = ['low-focus', 'random', 'spread', 'clumped', 'fibonacci'];

  for (let i = 0; i < count; i++) {
    const name = BOT_NAMES[i % BOT_NAMES.length] + (i >= BOT_NAMES.length ? ` ${Math.floor(i / BOT_NAMES.length) + 1}` : '');
    const strategy = strategies[Math.floor(Math.random() * strategies.length)];
    const avatarColor = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];

    bots.push({
      id: `bot-${i}-${Math.random().toString(36).substr(2, 4)}`,
      name,
      isHuman: false,
      strategy,
      avatarColor
    });
  }
  return bots;
}

// Calculate bids for a bot based on strategy and settings
export function simulateBotBids(bot: Bidder, numBidsToPlace: number, budgetMax: number): Bid[] {
  const bids: Bid[] = [];
  const placedAmounts = new Set<number>();

  const getValidBid = (generator: () => number): number => {
    let attempts = 0;
    while (attempts < 50) {
      const val = generator();
      if (val >= 0.01 && val <= budgetMax && !placedAmounts.has(val)) {
        return val;
      }
      attempts++;
    }
    // Fallback to random if strategy fails to find unique bid within bounds
    return getRandomCents(0.01, budgetMax);
  };

  for (let b = 0; b < numBidsToPlace; b++) {
    let bidAmount = 0.01;

    switch (bot.strategy) {
      case 'low-focus':
        bidAmount = getValidBid(() => getRandomCents(0.01, Math.min(budgetMax, 0.25)));
        break;

      case 'random':
        bidAmount = getValidBid(() => getRandomCents(0.01, budgetMax));
        break;

      case 'spread':
        bidAmount = getValidBid(() => {
          // Spread bids evenly based on budget and position
          const step = budgetMax / (numBidsToPlace + 1);
          const nominal = step * (b + 1) + getRandomCents(-0.05, 0.05);
          return Math.max(0.01, Math.min(budgetMax, Number(nominal.toFixed(2))));
        });
        break;

      case 'clumped':
        bidAmount = getValidBid(() => {
          const commonPoints = [0.07, 0.11, 0.25, 0.49, 0.50, 0.77, 0.99, 1.00, 1.25, 1.50, 1.99, 2.00];
          const choice = commonPoints[Math.floor(Math.random() * commonPoints.length)];
          const offset = Math.random() < 0.3 ? getRandomCents(-0.02, 0.02) : 0;
          return Number(Math.max(0.01, Math.min(budgetMax, choice + offset)).toFixed(2));
        });
        break;

      case 'fibonacci':
        bidAmount = getValidBid(() => {
          const fibCents = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610];
          const maxCent = budgetMax * 100;
          const choices = fibCents.filter(c => c <= maxCent);
          if (choices.length === 0) return getRandomCents(0.01, budgetMax);
          const centsVal = choices[Math.floor(Math.random() * choices.length)];
          return centsVal / 100;
        });
        break;

      default:
        bidAmount = getRandomCents(0.01, budgetMax);
    }

    placedAmounts.add(bidAmount);
    bids.push({
      bidderId: bot.id,
      bidderName: bot.name,
      amount: bidAmount,
      isHuman: false
    });
  }

  return bids;
}

// Compute statistics and determine results for all bids
export function processAuction(bids: Bid[], maxBidAllowed: number): {
  winningBid: Bid | null;
  stats: BidStats[];
  collisionsCount: number;
  uniqueCount: number;
} {
  // Group bids by amount
  const bidGroups: { [amount: number]: { name: string; isHuman: boolean }[] } = {};
  bids.forEach(bid => {
    // Avoid floating point precision issues by rounding to 2 decimal places
    const amt = Number(bid.amount.toFixed(2));
    if (!bidGroups[amt]) {
      bidGroups[amt] = [];
    }
    bidGroups[amt].push({ name: bid.bidderName, isHuman: bid.isHuman });
  });

  // Calculate stats for every amount that received bids, plus we can populate up to maxBidAllowed for charting if helpful
  const allAmounts = Object.keys(bidGroups).map(Number).sort((a, b) => a - b);
  
  let winningBid: Bid | null = null;
  let lowestUniqueAmount = Infinity;

  // Find lowest unique bid
  allAmounts.forEach(amt => {
    if (bidGroups[amt].length === 1 && amt < lowestUniqueAmount) {
      lowestUniqueAmount = amt;
      // Find the actual bid object
      const matchingBid = bids.find(b => Number(b.amount.toFixed(2)) === amt);
      if (matchingBid) {
        winningBid = matchingBid;
      }
    }
  });

  let collisionsCount = 0;
  let uniqueCount = 0;

  const stats: BidStats[] = allAmounts.map(amt => {
    const count = bidGroups[amt].length;
    let status: BidStats['status'] = 'none';

    if (count === 1) {
      uniqueCount++;
      if (amt === lowestUniqueAmount) {
        status = 'unique-winning';
      } else {
        status = 'unique-not-lowest';
      }
    } else {
      collisionsCount++;
      status = 'duplicate';
    }

    return {
      amount: amt,
      count,
      bidders: bidGroups[amt],
      status
    };
  });

  return {
    winningBid,
    stats,
    collisionsCount,
    uniqueCount
  };
}
