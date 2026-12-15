"use client";

import { Lock } from "lucide-react";

interface BadgeCardProps {
  icon: string;
  name: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
  compact?: boolean;
}

export function BadgeCard({ icon, name, description, unlocked, progress, target, compact = false }: BadgeCardProps) {
  const percentage = Math.min((progress / target) * 100, 100);

  if (compact) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-1 p-3 rounded-xl border transition-all w-full min-w-0 ${
          unlocked
            ? "bg-amber-500/10 border-amber-500/30 shadow-sm"
            : "bg-slate-100 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 opacity-60"
        }`}
      >
        <span className="text-2xl flex items-center justify-center h-8">
          {unlocked ? icon : <Lock className="h-4 w-4 text-muted-foreground" />}
        </span>
        <span className={`text-xs font-bold text-center leading-tight ${unlocked ? "text-foreground" : "text-muted-foreground"}`}>
          {name}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`flex items-center gap-4 p-4 rounded-xl border transition-all ${
        unlocked
          ? "bg-amber-500/5 border-amber-500/20 shadow-sm"
          : "bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800"
      }`}
    >
      <div className={`w-12 h-12 flex items-center justify-center rounded-xl text-2xl ${
        unlocked ? "bg-amber-500/10" : "bg-slate-200 dark:bg-slate-800"
      }`}>
        {unlocked ? icon : <Lock className="h-5 w-5 text-muted-foreground" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className={`font-bold text-sm ${unlocked ? "text-foreground" : "text-muted-foreground"}`}>{name}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        {!unlocked && (
          <div className="mt-2">
            <div className="h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary rounded-full transition-all duration-500"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-1">{progress} / {target}</p>
          </div>
        )}
      </div>
      {unlocked && (
        <span className="text-xs font-bold text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">Diraih</span>
      )}
    </div>
  );
}

export default BadgeCard;
