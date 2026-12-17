import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  PointElement,
  LineElement,
  ArcElement,
  Title,
  Tooltip,
  Legend,
  Filler
);

export const CHART_COLORS = {
  primaryBlue: '#1D4ED8',
  royalBlue: '#2563EB',
  skyBlue: '#0284C7',
  softBlue: '#93C5FD',
  emerald: '#16A34A',
  amber: '#D97706',
  crimson: '#DC2626',
  slateGrid: '#E2E8F0',
  slateTick: '#475569',
};

export const baseBarOptions: ChartOptions<'bar'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: false,
    },
    tooltip: {
      backgroundColor: '#0F172A',
      titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 'bold' },
      bodyFont: { family: 'JetBrains Mono', size: 12 },
      padding: 10,
      cornerRadius: 6,
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: CHART_COLORS.slateTick,
        font: { family: 'DM Sans', size: 11 },
      },
    },
    y: {
      beginAtZero: true,
      max: 100,
      grid: { color: CHART_COLORS.slateGrid },
      ticks: {
        color: CHART_COLORS.slateTick,
        font: { family: 'JetBrains Mono', size: 11 },
        callback: (value) => `${value}%`,
      },
    },
  },
};

export const baseLineOptions: ChartOptions<'line'> = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'top',
      labels: {
        boxWidth: 12,
        usePointStyle: true,
        color: '#334155',
        font: { family: 'DM Sans', size: 12 },
      },
    },
    tooltip: {
      backgroundColor: '#0F172A',
      titleFont: { family: 'Plus Jakarta Sans', size: 12, weight: 'bold' },
      bodyFont: { family: 'JetBrains Mono', size: 12 },
      padding: 10,
      cornerRadius: 6,
    },
  },
  scales: {
    x: {
      grid: { display: false },
      ticks: {
        color: CHART_COLORS.slateTick,
        font: { family: 'DM Sans', size: 11 },
      },
    },
    y: {
      beginAtZero: true,
      max: 100,
      grid: { color: CHART_COLORS.slateGrid },
      ticks: {
        color: CHART_COLORS.slateTick,
        font: { family: 'JetBrains Mono', size: 11 },
        callback: (value) => `${value}%`,
      },
    },
  },
};

export const baseDoughnutOptions: ChartOptions<'doughnut'> = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '64%',
  plugins: {
    legend: {
      position: 'bottom',
      labels: {
        boxWidth: 12,
        padding: 14,
        color: '#334155',
        font: { family: 'DM Sans', size: 12 },
      },
    },
    tooltip: {
      backgroundColor: '#0F172A',
      bodyFont: { family: 'JetBrains Mono', size: 12 },
      padding: 10,
      cornerRadius: 6,
    },
  },
};
