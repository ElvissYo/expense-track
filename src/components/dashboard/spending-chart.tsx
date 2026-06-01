"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from "recharts";
import { formatCurrency } from "@/lib/formatters";

export type ChartItem = {
  name: string;
  amount: number;
  color: string;
};

type SpendingChartProps = {
  data: ChartItem[];
};

export function SpendingChart({ data }: SpendingChartProps) {
  if (data.length === 0) {
    return (
      <div className="flex h-64 items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
        Belum ada pengeluaran bulan ini.
      </div>
    );
  }

  return (
    <div className="h-72 w-full">
      <ResponsiveContainer height="100%" width="100%">
        <BarChart data={data} margin={{ left: -20, right: 0, top: 12 }}>
          <CartesianGrid stroke="#e2e8f0" strokeDasharray="3 3" vertical={false} />
          <XAxis
            axisLine={false}
            dataKey="name"
            fontSize={11}
            interval={0}
            tickLine={false}
            tickMargin={10}
          />
          <Tooltip
            cursor={{ fill: "#f8fafc" }}
            formatter={(value) => [formatCurrency(Number(value)), "Total"]}
          />
          <Bar dataKey="amount" radius={[8, 8, 0, 0]}>
            {data.map((item) => (
              <Cell fill={item.color} key={item.name} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
