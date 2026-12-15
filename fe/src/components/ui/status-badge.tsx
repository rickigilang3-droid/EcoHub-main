import { cn } from "@/lib/utils";

interface StatusBadgeProps {
  status:
    | "VALIDATED"
    | "PENDING"
    | "PAID"
    | "PACKING"
    | "PACKAGED"
    | "SHIPPED"
    | "COMPLETED"
    | "CANCELLED"
    | "APPROVED"
    | "PICKED_UP"
    | "REJECTED"
    | "REGISTERED"
    | "ATTENDED";
  className?: string;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  VALIDATED: {
    label: "Tervalidasi",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  PENDING: {
    label: "Menunggu",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  },
  PAID: {
    label: "Menunggu Admin",
    className: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  },
  PACKING: {
    label: "Sedang Dikemas",
    className: "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-400",
  },
  PACKAGED: {
    label: "Sudah Dikemas",
    className: "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400",
  },
  SHIPPED: {
    label: "Sedang Dikirim",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  COMPLETED: {
    label: "Selesai",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
  CANCELLED: {
    label: "Dibatalkan",
    className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  APPROVED: {
    label: "Disetujui",
    className: "bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-400",
  },
  PICKED_UP: {
    label: "Sudah Dijemput",
    className: "bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400",
  },
  REJECTED: {
    label: "Ditolak",
    className: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  },
  REGISTERED: {
    label: "Terdaftar",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  },
  ATTENDED: {
    label: "Hadir",
    className: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400",
  },
};

export function StatusBadge({ status, className }: StatusBadgeProps) {
  const config = statusConfig[status] || { label: status, className: "bg-slate-100 text-foreground" };
  
  return (
    <span
      className={cn(
        "inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  );
}

export default StatusBadge;
