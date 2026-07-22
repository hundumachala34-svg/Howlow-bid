/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useMemo } from 'react';
import {
  TrendingDown,
  Info,
  Play,
  RotateCcw,
  Sparkles,
  Cpu,
  Users,
  DollarSign,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Trash2,
  Plus,
  HelpCircle,
  Trophy,
  Apple,
  Gamepad2,
  Watch,
  Coffee,
  Gem,
  Award,
  Zap,
  ChevronRight,
  TrendingUp,
  Settings
} from 'lucide-react';
import { AuctionItem, Bid, BidStats, AuctionRound, Bidder, BotStrategy } from './types';
import {
  AUCTION_ITEMS,
  BOT_STRATEGIES,
  generateBots,
  simulateBotBids,
  processAuction
} from './utils/auctionEngine';

// Mapping helper to render lucide icons dynamically
const renderItemIcon = (iconName: string, className: string = "w-6 h-6") => {
  switch (iconName) {
    case 'Apple':
      return <Apple className={className} id={`icon-apple`} />;
    case 'Gamepad2':
      return <Gamepad2 className={className} id={`icon-gamepad`} />;
    case 'Watch':
      return <Watch className={className} id={`icon-watch`} />;
    case 'Coffee':
      return <Coffee className={className} id={`icon-coffee`} />;
    case 'Gem':
      return <Gem className={className} id={`icon-gem`} />;
    default:
      return <Gem className={className} id={`icon-default`} />;
  }
};

export default function App() {
  // --- STATE ---
  const [items] = useState<AuctionItem[]>(AUCTION_ITEMS);
  const [selectedItem, setSelectedItem] = useState<AuctionItem>(AUCTION_ITEMS[0]);
  const [botCount, setBotCount] = useState<number>(18);
  const [bidsPerBot, setBidsPerBot] = useState<number>(2);
  const [maxBidsLimit, setMaxBidsLimit] = useState<number>(3); // Max bids human can place
  
  const [humanBidsQueue, setHumanBidsQueue] = useState<number[]>([]);
  const [bidInput, setBidInput] = useState<string>('');
  const [bidError, setBidError] = useState<string>('');

  const [simulationState, setSimulationState] = useState<'idle' | 'bidding' | 'revealing' | 'completed'>('idle');
  const [countdown, setCountdown] = useState<number>(3);
  
  const [currentRound, setCurrentRound] = useState<AuctionRound | null>(null);
  const [collisions, setCollisions] = useState<number>(0);
  const [uniqueBidsCount, setUniqueBidsCount] = useState<number>(0);
  const [allRoundStats, setAllRoundStats] = useState<BidStats[]>([]);
  
  const [selectedCell, setSelectedCell] = useState<BidStats | null>(null);
  const [history, setHistory] = useState<AuctionRound[]>([]);
  const [activeTab, setActiveTab] = useState<'auction' | 'history' | 'bots' | 'guide'>('auction');
  const [showSettings, setShowSettings] = useState<boolean>(false);

  // --- BOT MANAGEMENT ---
  const [bots, setBots] = useState<Bidder[]>([]);

  // Initialize bots once on mount or when count changes
  useEffect(() => {
    setBots(generateBots(botCount));
  }, [botCount]);

  // --- STATS COMPUTATION ---
  const humanScore = useMemo(() => {
    return history.filter(round => round.winner && round.winner.isHuman)
      .reduce((sum, round) => sum + round.item.value, 0);
  }, [history]);

  const botScore = useMemo(() => {
    return history.filter(round => round.winner && !round.winner.isHuman)
      .reduce((sum, round) => sum + round.item.value, 0);
  }, [history]);

  const totalBidsPlacedByHumanCount = useMemo(() => {
    return history.reduce((sum, round) => sum + round.bids.filter(b => b.isHuman).length, 0);
  }, [history]);

  const totalSpentByHuman = useMemo(() => {
    return history.reduce((sum, round) => {
      const humanBids = round.bids.filter(b => b.isHuman);
      const bidSum = humanBids.reduce((s, b) => s + b.amount, 0);
      return sum + bidSum;
    }, 0);
  }, [history]);

  // Max bid threshold helper (for visual bounds, e.g. $1.50 or $2.00)
  const maxBiddingRange = 1.50;

  // Pre-fill general cell data for cents from $0.01 to $1.50 to guarantee consistent grid render
  const fullCentGrid = useMemo(() => {
    const grid: BidStats[] = [];
    for (let c = 1; c <= Math.round(maxBiddingRange * 100); c++) {
      const amount = c / 100;
      const matchedStat = allRoundStats.find(s => Math.abs(s.amount - amount) < 0.001);
      
      if (matchedStat) {
        grid.push(matchedStat);
      } else {
        grid.push({
          amount,
          count: 0,
          bidders: [],
          status: 'none'
        });
      }
    }
    return grid;
  }, [allRoundStats]);

  // --- HANDLERS ---
  const handleAddBidToQueue = () => {
    setBidError('');
    const amt = parseFloat(bidInput);
    
    if (isNaN(amt)) {
      setBidError('Please enter a valid numeric amount.');
      return;
    }
    if (amt < 0.01) {
      setBidError('Minimum bid is $0.01.');
      return;
    }
    if (amt > maxBiddingRange) {
      setBidError(`Maximum simulated range is $${maxBiddingRange.toFixed(2)} to keep results focused.`);
      return;
    }
    
    // Check for 2 decimal places maximum
    const centsString = (amt * 100).toFixed(4);
    if (Math.abs(parseFloat(centsString) - Math.round(parseFloat(centsString))) > 0.01) {
      setBidError('Bids must be in whole cents (e.g. $0.05, $1.12).');
      return;
    }

    const roundedAmt = Number(amt.toFixed(2));

    if (humanBidsQueue.includes(roundedAmt)) {
      setBidError('You already have this bid queued for this round.');
      return;
    }

    if (humanBidsQueue.length >= maxBidsLimit) {
      setBidError(`You can only place up to ${maxBidsLimit} bids per item to mimic premium auction rules.`);
      return;
    }

    setHumanBidsQueue([...humanBidsQueue, roundedAmt].sort((a, b) => a - b));
    setBidInput('');
  };

  const handleRemoveBidFromQueue = (amt: number) => {
    setHumanBidsQueue(humanBidsQueue.filter(b => b !== amt));
  };

  const handleClearQueue = () => {
    setHumanBidsQueue([]);
    setBidError('');
  };

  const runSimulation = () => {
    if (simulationState !== 'idle' && simulationState !== 'completed') return;
    
    setSimulationState('bidding');
    setSelectedCell(null);

    // Short animated countdown to feel exciting!
    let count = 3;
    setCountdown(count);
    
    const interval = setInterval(() => {
      count--;
      if (count > 0) {
        setCountdown(count);
      } else {
        clearInterval(interval);
        setSimulationState('revealing');
        
        setTimeout(() => {
          executeAuctionProcessing();
        }, 800);
      }
    }, 600);
  };

  const executeAuctionProcessing = () => {
    // 1. Prepare human bids
    const humanBids: Bid[] = humanBidsQueue.map(amt => ({
      bidderId: 'human-user',
      bidderName: 'You (Player)',
      amount: amt,
      isHuman: true
    }));

    // 2. Generate bot bids
    const allBotBids: Bid[] = [];
    bots.forEach(bot => {
      // Each bot places random bids based on strategic tendency
      const bidsCount = Math.floor(Math.random() * bidsPerBot) + 1;
      const simulated = simulateBotBids(bot, bidsCount, maxBiddingRange);
      allBotBids.push(...simulated);
    });

    // 3. Combine and process
    const totalBids = [...humanBids, ...allBotBids];
    const result = processAuction(totalBids, maxBiddingRange);

    const round: AuctionRound = {
      id: `round-${Date.now()}`,
      item: selectedItem,
      bids: totalBids,
      winner: result.winningBid,
      timestamp: new Date(),
      bidLimit: maxBidsLimit
    };

    // 4. Set state
    setCurrentRound(round);
    setCollisions(result.collisionsCount);
    setUniqueBidsCount(result.uniqueCount);
    setAllRoundStats(result.stats);
    setHistory(prev => [round, ...prev]);
    setSimulationState('completed');

    // Auto-select the winning cell if there is one
    if (result.winningBid) {
      const winningAmount = result.winningBid.amount;
      const matchedStat = result.stats.find(s => Math.abs(s.amount - winningAmount) < 0.001);
      if (matchedStat) {
        setSelectedCell(matchedStat);
      }
    }
  };

  const handleQuickPlayTutorial = () => {
    // Queues 3 clever bids for the user
    setHumanBidsQueue([0.02, 0.07, 0.15]);
  };

  const handleResetSimulator = () => {
    setHistory([]);
    setHumanBidsQueue([]);
    setAllRoundStats([]);
    setCurrentRound(null);
    setSelectedCell(null);
    setSimulationState('idle');
  };

  // Switch items safely and reset queuing
  const handleItemSelect = (item: AuctionItem) => {
    setSelectedItem(item);
    setHumanBidsQueue([]);
    setSimulationState('idle');
    setCurrentRound(null);
    setSelectedCell(null);
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col font-sans" id="app-root">
      {/* HEADER BAR */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-40 px-4 py-3.5" id="header-main">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-gradient-to-tr from-amber-500 to-amber-300 p-2.5 rounded-xl shadow-lg shadow-amber-500/10">
              <TrendingDown className="w-6 h-6 text-slate-900" id="brand-logo" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                How Low Can You Bid?
              </h1>
              <p className="text-xs text-slate-400 font-mono">Lowest Unique Bid Auction Simulator</p>
            </div>
          </div>

          {/* Quick Scoreboard in Header */}
          <div className="flex items-center gap-4 bg-slate-950/60 px-4 py-2 rounded-xl border border-slate-800/80 text-sm font-mono" id="quick-scoreboard">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span className="text-slate-400">Your Loot:</span>
              <span className="text-emerald-400 font-bold">${humanScore}</span>
            </div>
            <div className="w-[1px] h-4 bg-slate-800"></div>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-indigo-400"></span>
              <span className="text-slate-400">Bots Loot:</span>
              <span className="text-indigo-400 font-bold">${botScore}</span>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTAINER */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-6 flex flex-col gap-6" id="main-content">
        
        {/* APP MODE TABS */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-2" id="navigation-tabs">
          <div className="flex gap-2">
            <button
              id="tab-btn-auction"
              onClick={() => setActiveTab('auction')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                activeTab === 'auction'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              🎮 Auction Arena
            </button>
            <button
              id="tab-btn-history"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              📜 Ledger & History ({history.length})
            </button>
            <button
              id="tab-btn-bots"
              onClick={() => setActiveTab('bots')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                activeTab === 'bots'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              🤖 Smart Bidders
            </button>
            <button
              id="tab-btn-guide"
              onClick={() => setActiveTab('guide')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer ${
                activeTab === 'guide'
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              💡 How It Works
            </button>
          </div>

          <button
            id="toggle-settings-btn"
            onClick={() => setShowSettings(!showSettings)}
            className={`p-2 rounded-lg border transition-all cursor-pointer text-xs flex items-center gap-1.5 ${
              showSettings 
                ? 'bg-slate-800 text-white border-slate-700' 
                : 'text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800/30'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
        </div>

        {/* SETTINGS DRAWER PANEL */}
        {showSettings && (
          <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6 animate-fade-in" id="settings-panel">
            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <Users className="w-3.5 h-3.5 text-amber-400" /> Competitors count
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="settings-bot-count"
                  type="range"
                  min="5"
                  max="25"
                  step="1"
                  value={botCount}
                  onChange={(e) => setBotCount(parseInt(e.target.value))}
                  className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <span className="font-mono text-sm text-white font-bold min-w-[2.5rem] text-right bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                  {botCount} bots
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">Increasing bot count raises the risk of bid collisions.</p>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <Cpu className="w-3.5 h-3.5 text-amber-400" /> Target Bids Per Bot
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="settings-bids-per-bot"
                  type="range"
                  min="1"
                  max="3"
                  step="1"
                  value={bidsPerBot}
                  onChange={(e) => setBidsPerBot(parseInt(e.target.value))}
                  className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <span className="font-mono text-sm text-white font-bold min-w-[2.5rem] text-right bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                  1-{bidsPerBot}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">Maximum bids each opponent can randomly throw into the pool.</p>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5 mb-2">
                <DollarSign className="w-3.5 h-3.5 text-amber-400" /> Max Bids Allowed per Item
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="settings-max-bids"
                  type="range"
                  min="1"
                  max="5"
                  step="1"
                  value={maxBidsLimit}
                  onChange={(e) => setMaxBidsLimit(parseInt(e.target.value))}
                  className="flex-1 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-amber-500"
                />
                <span className="font-mono text-sm text-white font-bold min-w-[2.5rem] text-right bg-slate-900 px-2 py-0.5 rounded border border-slate-800">
                  {maxBidsLimit} max
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1.5">Maximum entries you can submit to single-handedly block competitors.</p>
            </div>
          </div>
        )}

        {/* --- MAIN TABS ROUTING --- */}

        {/* 1. AUCTION ARENA TAB */}
        {activeTab === 'auction' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" id="auction-arena-view">
            
            {/* LEFT COLUMN: ITEM SELECTOR, BID QUEUER, ACTION CONTROLS */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              
              {/* ITEM CHOOSER CARD */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 flex flex-col gap-4 shadow-xl" id="item-chooser-card">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-400" /> Select Item to Bid On
                  </h3>
                  <span className="text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    5 Unique Items
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-2" id="items-grid">
                  {items.map((item) => {
                    const isSelected = selectedItem.id === item.id;
                    return (
                      <button
                        key={item.id}
                        id={`item-btn-${item.id}`}
                        onClick={() => handleItemSelect(item)}
                        title={`${item.name} ($${item.value})`}
                        className={`p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 transition-all relative cursor-pointer group ${
                          isSelected
                            ? 'bg-amber-500/10 border-amber-500 text-amber-300 ring-2 ring-amber-500/30'
                            : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        {renderItemIcon(item.image, `w-6 h-6 transition-transform group-hover:scale-110 ${isSelected ? 'text-amber-400' : 'text-slate-400'}`)}
                        <span className="text-[10px] font-bold font-mono text-center truncate max-w-full">
                          ${item.value}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* CURRENT ITEM SPECIFICS */}
                <div className="bg-slate-900/50 p-4 rounded-xl border border-slate-800/60 flex gap-4 items-start" id="selected-item-info">
                  <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-amber-400 shadow-inner">
                    {renderItemIcon(selectedItem.image, "w-8 h-8 text-amber-400")}
                  </div>
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{selectedItem.name}</h4>
                    <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{selectedItem.description}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs">
                      <span className="text-slate-500">Retail Value:</span>
                      <span className="text-emerald-400 font-bold font-mono text-sm">${selectedItem.value}.00</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* BIDS PLACEMENT INTERACTIVE CARD */}
              <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800 flex flex-col gap-4 shadow-xl" id="bids-placement-card">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" /> Put Your Bids in Play
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">
                    Limit: {humanBidsQueue.length}/{maxBidsLimit} bids
                  </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Enter bid amounts from <strong className="text-slate-200">$0.01</strong> to <strong className="text-slate-200">${maxBiddingRange.toFixed(2)}</strong>. 
                  Strategize to hit numbers you think computer bots will completely ignore or overshoot!
                </p>

                {/* INPUT CONTROL */}
                <div className="flex flex-col gap-1.5" id="bid-input-group">
                  <div className="flex gap-2 relative">
                    <div className="relative flex-1">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-mono text-sm">$</span>
                      <input
                        id="bid-amount-input"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max={maxBiddingRange}
                        value={bidInput}
                        onChange={(e) => {
                          setBidInput(e.target.value);
                          setBidError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleAddBidToQueue();
                        }}
                        placeholder="0.05"
                        disabled={simulationState === 'bidding' || simulationState === 'revealing'}
                        className="w-full bg-slate-900 border border-slate-800 rounded-xl py-2.5 pl-8 pr-4 text-sm text-white font-mono placeholder:text-slate-600 focus:outline-none focus:border-amber-500/80 focus:ring-1 focus:ring-amber-500/80 transition-all disabled:opacity-50"
                      />
                    </div>
                    <button
                      id="add-bid-btn"
                      onClick={handleAddBidToQueue}
                      disabled={simulationState === 'bidding' || simulationState === 'revealing' || !bidInput}
                      className="bg-amber-500 text-slate-950 px-4 py-2.5 rounded-xl font-bold text-sm hover:bg-amber-400 transition-all cursor-pointer flex items-center gap-1.5 shadow-lg shadow-amber-500/10 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-4 h-4" /> Add Bid
                    </button>
                  </div>
                  {bidError && (
                    <span className="text-rose-400 text-xs font-mono flex items-center gap-1" id="bid-error-msg">
                      <AlertTriangle className="w-3 h-3 flex-shrink-0" /> {bidError}
                    </span>
                  )}
                </div>

                {/* QUEUED BIDS GRID */}
                <div className="bg-slate-900/60 p-4 rounded-xl border border-slate-800/80 flex flex-col gap-3 min-h-[5.5rem]" id="queued-bids-list">
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                    <span>Your Current Bids</span>
                    {humanBidsQueue.length > 0 && (
                      <button
                        id="clear-queue-btn"
                        onClick={handleClearQueue}
                        className="hover:text-rose-400 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Clear All
                      </button>
                    )}
                  </div>

                  {humanBidsQueue.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center py-2">
                      <p className="text-xs text-slate-500">No active bids. Try entering <strong className="text-amber-400">$0.05</strong> or click below:</p>
                      <button
                        id="quick-tutorial-btn"
                        onClick={handleQuickPlayTutorial}
                        className="text-[11px] font-bold text-amber-500 hover:text-amber-400 mt-2 hover:underline cursor-pointer"
                      >
                        ⚡ Autofill Smart Spread ($0.02, $0.07, $0.15)
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2" id="bids-pills-container">
                      {humanBidsQueue.map((amt) => (
                        <div
                          key={amt}
                          id={`bid-pill-${amt.toString().replace('.', '-')}`}
                          className="bg-slate-950 border border-slate-800 pl-3.5 pr-2 py-1.5 rounded-xl flex items-center gap-2 text-sm font-mono text-white animate-fade-in group hover:border-amber-500/50 transition-colors"
                        >
                          <span className="font-bold text-amber-400">${amt.toFixed(2)}</span>
                          <button
                            id={`remove-bid-btn-${amt.toString().replace('.', '-')}`}
                            onClick={() => handleRemoveBidFromQueue(amt)}
                            title="Remove this bid"
                            className="text-slate-500 hover:text-rose-400 p-0.5 rounded hover:bg-slate-900 transition-all cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* RUN AUCTION SIMULATOR TRIGGER */}
                <button
                  id="run-auction-btn"
                  onClick={runSimulation}
                  disabled={simulationState === 'bidding' || simulationState === 'revealing' || humanBidsQueue.length === 0}
                  className={`w-full py-4 rounded-xl font-bold tracking-wide text-sm transition-all shadow-xl flex items-center justify-center gap-2 cursor-pointer ${
                    humanBidsQueue.length === 0
                      ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/30'
                      : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 hover:from-amber-400 hover:to-yellow-300 shadow-amber-500/10'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" /> Run Auction Simulation ({botCount} Competitors)
                </button>
              </div>

              {/* QUICK STRATEGY TRIVIA OR METRIC */}
              <div className="bg-slate-950/40 p-4 rounded-2xl border border-slate-800/60 text-xs text-slate-400 leading-relaxed flex gap-3" id="tip-card">
                <Info className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold text-slate-300 block mb-1">Winning Strategy Tip</span>
                  The standard bidding density clusters around whole cents like $0.05, $0.10, and $0.50. 
                  Try picking non-intuitive numbers (e.g., $0.03, $0.08, $0.14) to maximize your chances of remaining unique!
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: DETAILED INTERACTIVE HEATMAP & RESULTS */}
            <div className="lg:col-span-7 flex flex-col gap-6">
              
              {/* STATUS OR ACTIVE STATE SHOWCASE */}
              <div className="bg-slate-950 rounded-2xl border border-slate-800 p-6 flex flex-col gap-6 shadow-xl relative overflow-hidden" id="main-viewscreen">
                
                {/* 1. IDLE/EMPTY STATE */}
                {simulationState === 'idle' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-12" id="viewscreen-idle">
                    <div className="w-16 h-16 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center mb-4">
                      <Zap className="w-8 h-8 text-slate-600 animate-pulse" />
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Simulating Live Price Clashes</h3>
                    <p className="text-sm text-slate-400 max-w-sm leading-relaxed mb-6">
                      Add your desired bids on the left, select an item, and click simulation to generate all competitor bids instantly!
                    </p>
                    <div className="flex gap-4">
                      <button
                        id="idle-autofill-btn"
                        onClick={handleQuickPlayTutorial}
                        className="text-xs bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 px-4 py-2 rounded-lg cursor-pointer"
                      >
                        Quick-Fill Custom Bids
                      </button>
                      <button
                        id="idle-guide-btn"
                        onClick={() => setActiveTab('guide')}
                        className="text-xs text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        How is Lowest Unique Bid calculated?
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. COUNTDOWN ACTIVE STATE */}
                {simulationState === 'bidding' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-12" id="viewscreen-counting">
                    <div className="w-24 h-24 rounded-full border-4 border-dashed border-amber-500 animate-spin flex items-center justify-center mb-6">
                      <span className="text-3xl font-extrabold text-white font-mono">{countdown}</span>
                    </div>
                    <h3 className="text-lg font-bold text-white mb-2">Polling Competitor Bids...</h3>
                    <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
                      Bots are running their strategic code. Calculating overlaps and finding unique cents.
                    </p>
                  </div>
                )}

                {/* 3. REVEALING STATE */}
                {simulationState === 'revealing' && (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-12 animate-pulse" id="viewscreen-revealing">
                    <Trophy className="w-16 h-16 text-amber-400 mb-4 animate-bounce" />
                    <h3 className="text-lg font-bold text-white mb-2">Revealing the Winning Bid!</h3>
                    <p className="text-sm text-slate-400 max-w-sm leading-relaxed">
                      Scanning from $0.01 up to detect the absolute lowest unique cent...
                    </p>
                  </div>
                )}

                {/* 4. COMPLETED RESULT ROUND SHOWCASE */}
                {simulationState === 'completed' && currentRound && (
                  <div className="flex flex-col gap-6 animate-fade-in" id="viewscreen-completed">
                    
                    {/* ROUND RESULTS CARD HEADER */}
                    <div className="bg-slate-900 border border-slate-800/80 rounded-2xl p-5 flex flex-col sm:flex-row items-center gap-4 justify-between" id="winner-banner">
                      <div className="flex items-center gap-4 text-center sm:text-left">
                        {currentRound.winner ? (
                          <>
                            <div className={`p-4 rounded-2xl ${currentRound.winner.isHuman ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400' : 'bg-indigo-500/10 border border-indigo-500/20 text-indigo-400'} shadow-lg`}>
                              <Trophy className="w-8 h-8" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-400 block mb-1">
                                Winning Bid Found!
                              </span>
                              <h4 className="text-lg font-extrabold text-white">
                                {currentRound.winner.isHuman ? '🎉 You Won!' : `🤖 ${currentRound.winner.bidderName} Won!`}
                              </h4>
                              <p className="text-xs text-slate-400 mt-0.5">
                                Secured the <strong className="text-slate-200">{currentRound.item.name}</strong> valued at <strong className="text-emerald-400">${currentRound.item.value}</strong>!
                              </p>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-400 shadow-lg">
                              <AlertTriangle className="w-8 h-8" />
                            </div>
                            <div>
                              <span className="text-[10px] font-bold font-mono uppercase tracking-wider text-slate-400 block mb-1">
                                No Winner This Round
                              </span>
                              <h4 className="text-lg font-extrabold text-white">
                                It's a Complete Draw!
                              </h4>
                              <p className="text-xs text-slate-400 mt-0.5">
                                Every single placed bid had at least 1 duplication clash.
                              </p>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="text-center sm:text-right bg-slate-950 px-4 py-3 rounded-xl border border-slate-800 min-w-[8rem]" id="winner-stat-pill">
                        <span className="text-[10px] font-bold font-mono text-slate-500 block mb-0.5 uppercase">Winning Amount</span>
                        <span className="text-2xl font-black font-mono text-amber-400">
                          {currentRound.winner ? `$${currentRound.winner.amount.toFixed(2)}` : 'N/A'}
                        </span>
                      </div>
                    </div>

                    {/* INTERACTIVE DENSITY/HEATMAP CHIPS */}
                    <div>
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-3">
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <TrendingDown className="w-4 h-4 text-amber-400" /> Cent Density Grid (1¢ to $1.50)
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Click any cell below to view exact bid lists and clash diagnostics.
                          </p>
                        </div>

                        {/* MAP LEGEND */}
                        <div className="flex flex-wrap gap-2 text-[10px] font-mono" id="grid-legend">
                          <span className="flex items-center gap-1 text-slate-400 bg-slate-900 border border-slate-800 px-2 py-0.5 rounded">
                            <span className="w-2.5 h-2.5 bg-slate-800 rounded border border-slate-700/60"></span> Empty (No Bids)
                          </span>
                          <span className="flex items-center gap-1 text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                            <span className="w-2.5 h-2.5 bg-emerald-500 rounded animate-pulse"></span> Unique Winner
                          </span>
                          <span className="flex items-center gap-1 text-sky-400 bg-sky-500/10 border border-sky-500/20 px-2 py-0.5 rounded">
                            <span className="w-2.5 h-2.5 bg-sky-500 rounded"></span> Unique but Higher
                          </span>
                          <span className="flex items-center gap-1 text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded">
                            <span className="w-2.5 h-2.5 bg-rose-500 rounded"></span> Duplicate Clash
                          </span>
                        </div>
                      </div>

                      {/* ACTUAL 150-CELL INTERACTIVE CENT GRID */}
                      <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800/80" id="heatmap-grid-container">
                        <div className="grid gap-1.5 max-h-[16rem] overflow-y-auto pr-1" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(3.1rem, 1fr))' }} id="cent-heatmap-grid">
                          {fullCentGrid.map((cell) => {
                            let cellBg = 'bg-slate-900 border-slate-800 text-slate-500 hover:border-slate-700';
                            let indicatorColor = '';
                            
                            if (cell.status === 'unique-winning') {
                              cellBg = 'bg-emerald-950/80 border-emerald-500 text-emerald-300 ring-1 ring-emerald-500/30';
                              indicatorColor = 'bg-emerald-400';
                            } else if (cell.status === 'unique-not-lowest') {
                              cellBg = 'bg-sky-950/50 border-sky-600/60 text-sky-300';
                              indicatorColor = 'bg-sky-400';
                            } else if (cell.status === 'duplicate') {
                              cellBg = 'bg-rose-950/40 border-rose-900/60 text-rose-300';
                              indicatorColor = 'bg-rose-500';
                            }

                            const isSelectedCell = selectedCell && Math.abs(selectedCell.amount - cell.amount) < 0.001;

                            return (
                              <button
                                key={cell.amount}
                                id={`cell-btn-${cell.amount.toString().replace('.', '-')}`}
                                onClick={() => setSelectedCell(cell)}
                                title={`$${cell.amount.toFixed(2)} (${cell.count} Bids)`}
                                className={`aspect-square p-0.5 rounded flex flex-col items-center justify-between text-[10px] font-mono border transition-all cursor-pointer relative group ${cellBg} ${
                                  isSelectedCell ? 'ring-2 ring-white/60 scale-105 z-10' : ''
                                }`}
                              >
                                {/* Mini Dot helper */}
                                {cell.count > 0 && (
                                  <span className={`w-1.5 h-1.5 rounded-full absolute top-1 right-1 ${indicatorColor}`} id={`indicator-${cell.amount.toString().replace('.', '-')}`}></span>
                                )}
                                <span className="text-[8px] opacity-40 font-bold block mt-0.5 leading-none">
                                  {Math.round(cell.amount * 100)}¢
                                </span>
                                <span className="text-xs font-bold leading-none mb-0.5">
                                  {cell.count > 0 ? cell.count : ''}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* DYNAMIC CELL INTERACTION/DETAILS PREVIEW */}
                    {selectedCell && (
                      <div className="bg-slate-900/60 border border-slate-800 p-4 rounded-xl flex flex-col gap-3 animate-fade-in" id="cell-detail-pane">
                        <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-extrabold text-white font-mono">
                              Bid Slot: ${selectedCell.amount.toFixed(2)}
                            </span>
                            <span className={`px-2 py-0.5 text-[10px] font-mono rounded font-bold ${
                              selectedCell.status === 'unique-winning' 
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' 
                                : selectedCell.status === 'unique-not-lowest'
                                ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                : selectedCell.status === 'duplicate'
                                ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                                : 'bg-slate-800 text-slate-400'
                            }`} id="cell-status-badge">
                              {selectedCell.status === 'unique-winning' && 'Lowest Unique Winner!'}
                              {selectedCell.status === 'unique-not-lowest' && 'Unique but Higher'}
                              {selectedCell.status === 'duplicate' && `Clash (Duplicated)`}
                              {selectedCell.status === 'none' && 'No Bids Placed'}
                            </span>
                          </div>

                          <span className="text-xs text-slate-400 font-mono">
                            {selectedCell.count} Bids Total
                          </span>
                        </div>

                        {selectedCell.count === 0 ? (
                          <p className="text-xs text-slate-500 italic">No bidders targeted this cent bracket. Perfect vacancy, but unoccupied.</p>
                        ) : (
                          <div className="flex flex-wrap gap-2" id="cell-bidders-list">
                            {selectedCell.bidders.map((bidder, idx) => (
                              <div
                                key={`${bidder.name}-${idx}`}
                                id={`bidder-badge-${bidder.name}-${idx}`}
                                className={`px-2.5 py-1 rounded-lg text-xs font-mono flex items-center gap-1.5 border ${
                                  bidder.isHuman
                                    ? 'bg-amber-500/10 text-amber-300 border-amber-500/20 font-bold ring-1 ring-amber-500/10'
                                    : 'bg-slate-950 text-slate-300 border-slate-800'
                                }`}
                              >
                                <span className={`w-1.5 h-1.5 rounded-full ${bidder.isHuman ? 'bg-amber-400 animate-pulse' : 'bg-slate-600'}`}></span>
                                {bidder.name}
                              </div>
                            ))}
                          </div>
                        )}

                        {selectedCell.status === 'duplicate' && (
                          <p className="text-[11px] text-rose-400 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" /> Duplicated bids are canceled. None of the {selectedCell.count} bidders can claim this amount!
                          </p>
                        )}
                        {selectedCell.status === 'unique-winning' && (
                          <p className="text-[11px] text-emerald-400 flex items-center gap-1">
                            <CheckCircle className="w-3.5 h-3.5 flex-shrink-0 animate-pulse" /> This was the absolute lowest non-duplicated cent. Clear victory!
                          </p>
                        )}
                      </div>
                    )}

                    {/* COMPACT METRICS BAR FOR THE ROUND */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center" id="round-metrics-bar">
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-800/80">
                        <span className="text-[10px] uppercase font-mono text-slate-500 block mb-0.5">Total Bids</span>
                        <span className="text-lg font-bold text-white font-mono">{currentRound.bids.length}</span>
                      </div>
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-800/80">
                        <span className="text-[10px] uppercase font-mono text-slate-500 block mb-0.5">Unique Cents</span>
                        <span className="text-lg font-bold text-sky-400 font-mono">{uniqueBidsCount}</span>
                      </div>
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-800/80">
                        <span className="text-[10px] uppercase font-mono text-slate-500 block mb-0.5">Clashed Cents</span>
                        <span className="text-lg font-bold text-rose-400 font-mono">{collisions}</span>
                      </div>
                      <div className="bg-slate-900/40 p-3 rounded-xl border border-slate-800/80">
                        <span className="text-[10px] uppercase font-mono text-slate-500 block mb-0.5">Clash Rate</span>
                        <span className="text-lg font-bold text-amber-500 font-mono">
                          {currentRound.bids.length > 0
                            ? `${Math.round((collisions / (collisions + uniqueBidsCount || 1)) * 100)}%`
                            : '0%'
                          }
                        </span>
                      </div>
                    </div>

                  </div>
                )}

              </div>

            </div>

          </div>
        )}

        {/* 2. HISTORY / LEDGER TAB */}
        {activeTab === 'history' && (
          <div className="bg-slate-950 rounded-2xl border border-slate-800 p-6 flex flex-col gap-6 shadow-xl" id="history-view">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-400" /> Historic Round Log Ledger
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Keep track of all simulated rounds, win statuses, and virtual payout values.
                </p>
              </div>

              {history.length > 0 && (
                <button
                  id="reset-history-btn"
                  onClick={handleResetSimulator}
                  className="px-4 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 hover:bg-rose-500/20 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear Simulator Data
                </button>
              )}
            </div>

            {/* PERFORMANCE METRICS IN HISTORY */}
            {history.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4" id="stats-summary-history">
                <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-xl flex items-center gap-4">
                  <div className="bg-emerald-500/10 p-3 rounded-xl border border-emerald-500/20 text-emerald-400">
                    <Trophy className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase block">Rounds Played</span>
                    <span className="text-xl font-bold text-white font-mono">{history.length} rounds</span>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-xl flex items-center gap-4">
                  <div className="bg-amber-500/10 p-3 rounded-xl border border-amber-500/20 text-amber-400">
                    <DollarSign className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase block">Total Fees Paid</span>
                    <span className="text-xl font-bold text-white font-mono">${totalSpentByHuman.toFixed(2)}</span>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800/80 p-4 rounded-xl flex items-center gap-4">
                  <div className="bg-purple-500/10 p-3 rounded-xl border border-purple-500/20 text-purple-400">
                    <Award className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[10px] font-mono text-slate-500 uppercase block">Total Value Looted</span>
                    <span className="text-xl font-bold text-emerald-400 font-mono">${humanScore}.00</span>
                  </div>
                </div>
              </div>
            )}

            {history.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center py-16" id="history-empty">
                <div className="w-16 h-16 bg-slate-900 border border-slate-800 rounded-2xl flex items-center justify-center mb-4 text-slate-600">
                  <RotateCcw className="w-6 h-6" />
                </div>
                <h4 className="text-base font-bold text-white mb-1">Ledger is Empty</h4>
                <p className="text-xs text-slate-400 max-w-xs leading-relaxed mb-4">
                  Run a few auction simulations in the first tab to view historical metrics.
                </p>
                <button
                  id="go-back-arena-btn"
                  onClick={() => setActiveTab('auction')}
                  className="bg-amber-500 text-slate-950 px-4 py-2 rounded-xl text-xs font-bold hover:bg-amber-400 transition-colors cursor-pointer"
                >
                  Return to Auction Arena
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto border border-slate-800 rounded-xl" id="history-table-container">
                <table className="w-full text-left border-collapse text-sm" id="history-table">
                  <thead>
                    <tr className="bg-slate-900 border-b border-slate-800 text-slate-400 text-xs font-mono uppercase">
                      <th className="p-4">Item</th>
                      <th className="p-4">Retail Value</th>
                      <th className="p-4">Your Bids</th>
                      <th className="p-4">Winner</th>
                      <th className="p-4">Winning Bid</th>
                      <th className="p-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 font-mono">
                    {history.map((round) => {
                      const isHumanWinner = round.winner && round.winner.isHuman;
                      const humanBidsInRound = round.bids.filter(b => b.isHuman).map(b => b.amount);

                      return (
                        <tr key={round.id} id={`row-${round.id}`} className="hover:bg-slate-900/30 transition-colors">
                          <td className="p-4 text-white font-bold font-sans">
                            <div className="flex items-center gap-2">
                              {renderItemIcon(round.item.image, "w-4 h-4 text-amber-400 flex-shrink-0")}
                              <span>{round.item.name}</span>
                            </div>
                          </td>
                          <td className="p-4 text-emerald-400 font-bold">${round.item.value}.00</td>
                          <td className="p-4">
                            <div className="flex flex-wrap gap-1">
                              {humanBidsInRound.map(amt => (
                                <span key={amt} className="bg-slate-900 border border-slate-800 px-1.5 py-0.5 rounded text-[11px] text-slate-300">
                                  ${amt.toFixed(2)}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="p-4">
                            {round.winner ? (
                              <span className={round.winner.isHuman ? 'text-emerald-400 font-bold' : 'text-indigo-400'}>
                                {round.winner.bidderName}
                              </span>
                            ) : (
                              <span className="text-slate-500 italic">No winner</span>
                            )}
                          </td>
                          <td className="p-4 font-bold text-amber-400">
                            {round.winner ? `$${round.winner.amount.toFixed(2)}` : '—'}
                          </td>
                          <td className="p-4">
                            {isHumanWinner ? (
                              <span className="text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 rounded text-xs font-bold font-sans flex items-center gap-1 w-fit">
                                <CheckCircle className="w-3.5 h-3.5" /> Won
                              </span>
                            ) : round.winner ? (
                              <span className="text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-1 rounded text-xs font-sans flex items-center gap-1 w-fit">
                                <XCircle className="w-3.5 h-3.5 text-slate-500" /> Lost
                              </span>
                            ) : (
                              <span className="text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2.5 py-1 rounded text-xs font-sans flex items-center gap-1 w-fit">
                                <AlertTriangle className="w-3.5 h-3.5" /> No Unique
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* 3. BOTS / COMPETITORS TAB */}
        {activeTab === 'bots' && (
          <div className="bg-slate-950 rounded-2xl border border-slate-800 p-6 flex flex-col gap-6 shadow-xl" id="bots-view">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <Cpu className="w-5 h-5 text-amber-400" /> Smart Bidding Bot Roster
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                View the algorithmic personalities competing against you. Bots evaluate values and place multiple mathematical bids.
              </p>
            </div>

            {/* BOT PERSONALITIES */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4" id="strategies-breakdown">
              {BOT_STRATEGIES.map((strat) => {
                const countOfStrategy = bots.filter(b => b.strategy === strat.type).length;

                return (
                  <div key={strat.type} id={`strat-card-${strat.type}`} className="bg-slate-900/50 p-4 rounded-xl border border-slate-800 flex gap-4 items-start">
                    <div className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 text-amber-400 font-mono text-sm font-black">
                      {strat.type === 'low-focus' && '0.01'}
                      {strat.type === 'random' && 'RND'}
                      {strat.type === 'spread' && 'SPR'}
                      {strat.type === 'clumped' && '.99'}
                      {strat.type === 'fibonacci' && 'FIB'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-bold text-white">{strat.name}</h4>
                        <span className="text-[10px] font-mono bg-slate-950 px-2 py-0.5 rounded border border-slate-800 text-slate-400">
                          {countOfStrategy} Active Bots
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">{strat.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* LIVE ROSTER TABLE */}
            <div className="border border-slate-800 rounded-xl overflow-hidden" id="roster-table-container">
              <div className="bg-slate-900 px-4 py-3 border-b border-slate-800 text-xs font-mono uppercase text-slate-400 flex items-center justify-between">
                <span>Roster of Simulated Players</span>
                <span>{bots.length} Active Rivals</span>
              </div>
              <div className="max-h-[16rem] overflow-y-auto divide-y divide-slate-800/40">
                {bots.map((bot, idx) => (
                  <div key={bot.id} id={`bot-row-${idx}`} className="px-4 py-3 flex items-center justify-between hover:bg-slate-900/20 text-sm">
                    <div className="flex items-center gap-3">
                      <div className={`w-2.5 h-2.5 rounded-full ${bot.avatarColor}`}></div>
                      <span className="font-bold text-slate-200 font-mono">{bot.name}</span>
                    </div>

                    <div className="flex items-center gap-3 text-xs">
                      <span className="text-slate-500">Strategy:</span>
                      <span className="bg-slate-900 px-2 py-0.5 rounded border border-slate-800 text-amber-400 font-mono">
                        {BOT_STRATEGIES.find(s => s.type === bot.strategy)?.name || bot.strategy}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* 4. GUIDE TAB */}
        {activeTab === 'guide' && (
          <div className="bg-slate-950 rounded-2xl border border-slate-800 p-6 flex flex-col gap-6 shadow-xl" id="guide-view">
            <div>
              <h3 className="text-lg font-bold text-white flex items-center gap-2">
                <HelpCircle className="w-5 h-5 text-amber-400" /> What is a Lowest Unique Bid Auction?
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Learn the theory, rules, and mathematical tricks to outsmart bots and win virtual auctions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="guide-details">
              {/* Core concept explanation */}
              <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-800 flex flex-col gap-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5 border-b border-slate-800 pb-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400" /> Core Auction Rules
                </h4>
                <ul className="text-xs text-slate-400 space-y-3 list-disc list-inside leading-relaxed">
                  <li>
                    Every participant places one or more <strong className="text-slate-200">anonymous bids</strong> in cents (e.g. $0.05).
                  </li>
                  <li>
                    A bid is <strong className="text-rose-400">duplicated</strong> and invalid if any other player places the exact same amount.
                  </li>
                  <li>
                    Once all bids are polled, we scan from the lowest possible number (<strong className="text-amber-400">$0.01</strong>) upwards.
                  </li>
                  <li>
                    The participant with the <strong className="text-emerald-400">absolute lowest amount that is completely unique</strong> wins the item!
                  </li>
                </ul>
              </div>

              {/* Strategy helper */}
              <div className="bg-slate-900/40 p-5 rounded-xl border border-slate-800 flex flex-col gap-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-1.5 border-b border-slate-800 pb-2">
                  <TrendingUp className="w-4 h-4 text-amber-400" /> Bidder Tactics
                </h4>
                <div className="text-xs text-slate-400 space-y-3 leading-relaxed">
                  <p>
                    <strong>The Penny Wall:</strong> Many bots bid $0.01 or $0.02. If you also bid $0.01, you are guaranteed to clash and cancel them out. This makes higher numbers like $0.04 to $0.12 extremely fertile territory.
                  </p>
                  <p>
                    <strong>Multi-Bid Hedging:</strong> Placing a spread of bids (e.g. $0.03, $0.07, $0.11) allows you to "carpet" the lower region. If one of your bids clashingly fails, your other bids might remain clean!
                  </p>
                  <p>
                    <strong>Dynamic Spacing:</strong> Keep your bids away from standard psychological clumps. Bots love bidding round cents like $0.50 or $1.00. Odd decimal values are significantly safer.
                  </p>
                </div>
              </div>
            </div>

            {/* VISUAL CRASH-COURSE SCENARIO */}
            <div className="bg-slate-900 p-5 rounded-xl border border-slate-800/80" id="guide-example-box">
              <h4 className="text-sm font-bold text-white mb-3">Hypothetical Example Scenario</h4>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 font-mono text-xs">
                <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
                  <span className="text-rose-400 font-bold block mb-1">$0.01</span>
                  <p className="text-[10px] text-slate-500">Alice & Bob bid</p>
                  <span className="text-[10px] font-bold text-rose-500 block mt-2">❌ Clash</span>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-emerald-500/50 text-emerald-300 text-center ring-1 ring-emerald-500/10">
                  <span className="text-emerald-400 font-bold block mb-1">$0.02</span>
                  <p className="text-[10px] text-slate-400">Charlie bids</p>
                  <span className="text-[10px] font-bold text-emerald-400 block mt-2">👑 Winner (Unique)</span>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
                  <span className="text-rose-400 font-bold block mb-1">$0.03</span>
                  <p className="text-[10px] text-slate-500">Dave & Eve bid</p>
                  <span className="text-[10px] font-bold text-rose-500 block mt-2">❌ Clash</span>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
                  <span className="text-sky-400 font-bold block mb-1">$0.04</span>
                  <p className="text-[10px] text-slate-400">Frank bids</p>
                  <span className="text-[10px] font-bold text-sky-400 block mt-2">✔️ Unique (Higher)</span>
                </div>
                <div className="bg-slate-950 p-3 rounded border border-slate-800 text-center">
                  <span className="text-slate-600 block mb-1">$0.05</span>
                  <p className="text-[10px] text-slate-600">No Bidders</p>
                  <span className="text-[10px] text-slate-600 block mt-2">Empty</span>
                </div>
              </div>
            </div>
          </div>
        )}

      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-800 bg-slate-950/60 py-6 px-4 mt-auto text-center text-xs text-slate-500" id="footer-main">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <p>
            Designed & compiled for real-time bid logic. Compete securely without external database overhead.
          </p>
          <p className="font-mono text-[10px] text-slate-600">
            Local simulated time: {new Date().toLocaleTimeString()}
          </p>
        </div>
      </footer>
    </div>
  );
}
