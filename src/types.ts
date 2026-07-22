export type BotStrategy = 'low-focus' | 'random' | 'spread' | 'clumped' | 'fibonacci';

export interface Bidder {
  id: string;
  name: string;
  isHuman: boolean;
  strategy: BotStrategy | 'human';
  avatarColor: string;
}

export interface Bid {
  bidderId: string;
  bidderName: string;
  amount: number;
  isHuman: boolean;
}

export interface AuctionItem {
  id: string;
  name: string;
  value: number; // Retail value of the item
  image: string; // Icon name or simple description
  description: string;
}

export interface BidStats {
  amount: number;
  count: number;
  bidders: { name: string; isHuman: boolean }[];
  status: 'unique-winning' | 'unique-not-lowest' | 'duplicate' | 'none';
}

export interface AuctionRound {
  id: string;
  item: AuctionItem;
  bids: Bid[];
  winner: Bid | null;
  timestamp: Date;
  bidLimit: number; // Max bids allowed per player
}
