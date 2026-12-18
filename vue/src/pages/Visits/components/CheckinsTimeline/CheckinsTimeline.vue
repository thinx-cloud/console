<template>
  <div>
    <div v-if="hasData" style="height:280px">
      <line-chart :data="chartData" :options="chartOptions" />
    </div>
    <div v-else class="text-muted text-center py-5">
      No check-in data for this range.
    </div>
  </div>
</template>

<script>
// chart.js 4 + vue-chartjs 5 (D-06, replacing chart.js 2 + vue-chartjs 3). The chart is drawn to a
// <canvas> and needs no eval / new Function, so it runs under the console CSP (script-src without
// 'unsafe-eval'). Registration is explicit and happens ONCE at module scope: NOT `chart.js/auto`
// (that would register every controller and defeat tree-shaking). A controller or element missing
// from this list throws at render ("line" is not a registered controller); a missing Filler
// silently drops the area under the line (the dataset uses fill: true).
import { Line } from 'vue-chartjs';
import {
  Chart as ChartJS,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Filler,
  Legend,
  Tooltip,
} from 'chart.js';

ChartJS.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Filler, Legend, Tooltip);

function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default {
  name: 'CheckinsTimeline',

  // vue-chartjs 5 is declarative: <Line :data :options> reacts to prop changes by itself, so the
  // vue-chartjs 3 `extends: Line`, `mixins.reactiveProp` and `renderChart()` are all gone.
  components: { LineChart: Line },

  props: {
    range: {
      type: Number,
      default: 7,
      validator: v => [7, 31, 365].includes(v),
    },
    checkins: {
      type: Array,
      default: () => [],
    },
  },

  computed: {
    dailyCounts() {
      return this.checkins.reduce((acc, record) => {
        if (!record || !record.date) return acc;
        const d = new Date(record.date);
        if (isNaN(d.getTime())) return acc;
        const key = dayKey(d);
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, {});
    },

    dateAxis() {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const days = [];
      for (let i = this.range - 1; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        days.push(dayKey(d));
      }
      return days;
    },

    chartData() {
      return {
        labels: this.dateAxis,
        datasets: [
          {
            label: 'Device check-ins',
            data: this.dateAxis.map(day => this.dailyCounts[day] || 0),
            borderColor: '#3598dc',
            backgroundColor: 'rgba(53,152,220,0.1)',
            fill: true,
            pointRadius: 2,
          },
        ],
      };
    },

    // chart.js 2 -> 4 renames: top-level `legend` -> `plugins.legend`; `scales.yAxes[]` ->
    // `scales.y`; `ticks.beginAtZero` moved onto the scale (`ticks.precision` stays under ticks).
    chartOptions() {
      return {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
      };
    },

    hasData() {
      return this.checkins.length > 0;
    },
  },
};
</script>
