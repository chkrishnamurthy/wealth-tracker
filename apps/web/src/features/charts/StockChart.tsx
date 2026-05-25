"use client";

import * as React from "react";
import {
  createChart,
  ColorType,
  LineStyle,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from "lightweight-charts";
import { useThemeStore } from "@/stores/themeStore";

interface PricePoint {
  time: number;
  value: number;
}

interface StockChartProps {
  data: PricePoint[];
  previousClose?: number;
  height?: number;
  isGain?: boolean;
}

export function StockChart({
  data,
  previousClose,
  height = 320,
  isGain = true,
}: StockChartProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const chartRef = React.useRef<IChartApi | null>(null);
  const lineRef = React.useRef<ISeriesApi<"Area"> | null>(null);
  const theme = useThemeStore((s) => s.theme);

  // Initialize chart once
  React.useEffect(() => {
    if (!containerRef.current) return;
    const container = containerRef.current;

    const chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: theme === "dark" ? "#969ba1" : "#5f6368",
        fontFamily:
          "'Google Sans', 'Inter', system-ui, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: {
          color: theme === "dark" ? "#3c4043" : "#e8eaed",
          style: LineStyle.Solid,
        },
      },
      rightPriceScale: {
        borderVisible: false,
        scaleMargins: { top: 0.1, bottom: 0.1 },
      },
      timeScale: {
        borderVisible: false,
        timeVisible: true,
        secondsVisible: false,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      crosshair: {
        mode: 1,
        vertLine: {
          color: theme === "dark" ? "#5f6368" : "#80868b",
          width: 1,
          style: LineStyle.Solid,
          labelBackgroundColor: theme === "dark" ? "#3c4043" : "#5f6368",
        },
        horzLine: {
          color: theme === "dark" ? "#5f6368" : "#80868b",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: theme === "dark" ? "#3c4043" : "#5f6368",
        },
      },
      handleScroll: false,
      handleScale: false,
      autoSize: true,
    });

    chartRef.current = chart;

    const lineColor = isGain ? "#137333" : "#a50e0e";
    const fillColor = isGain
      ? "rgba(19, 115, 51, 0.10)"
      : "rgba(165, 14, 14, 0.10)";

    const series = chart.addAreaSeries({
      lineColor,
      topColor: fillColor,
      bottomColor: "rgba(0,0,0,0)",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      crosshairMarkerBackgroundColor: lineColor,
    });
    lineRef.current = series;

    return () => {
      chart.remove();
      chartRef.current = null;
      lineRef.current = null;
    };
    // Recreate when theme changes to pick up new colors
  }, [theme, isGain]);

  // Update data
  React.useEffect(() => {
    const series = lineRef.current;
    if (!series) return;
    series.setData(
      data.map((d) => ({
        time: d.time as UTCTimestamp,
        value: d.value,
      })),
    );

    // Add a horizontal dotted line for previous close
    if (previousClose != null) {
      // Remove any existing price line then add fresh
      // @ts-expect-error — lightweight-charts internal: priceLines
      series._previousCloseLine?.remove?.();
      const priceLine = series.createPriceLine({
        price: previousClose,
        color: theme === "dark" ? "#5f6368" : "#9aa0a6",
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: "Prev close",
      });
      // @ts-expect-error — attach for cleanup
      series._previousCloseLine = priceLine;
    }

    chartRef.current?.timeScale().fitContent();
  }, [data, previousClose, theme]);

  return (
    <div
      ref={containerRef}
      style={{ height: `${height}px` }}
      className="w-full"
    />
  );
}
