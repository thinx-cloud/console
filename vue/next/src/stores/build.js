import { defineStore } from 'pinia';
import { buildHash, buildYear, environment } from '../env.js';

// Minimal store: exposes the build-time values from src/env.js to components.
export const useBuildStore = defineStore('build', {
  state: () => ({ buildHash, buildYear, environment }),
});
