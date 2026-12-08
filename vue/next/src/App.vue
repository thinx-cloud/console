<script setup>
import { buildHash, buildYear, environment, MODE_MARKER } from './env.js';
</script>

<template>
  <main class="thx-skeleton">
    <h1>THiNX Console</h1>
    <p class="thx-build">
      Build <span class="build-hash">{{ buildHash }}</span>
      &middot; <span class="build-env">{{ environment }}</span>
      &middot; &copy; <span class="build-year">{{ buildYear }}</span>
    </p>
    <p class="thx-mode">{{ MODE_MARKER }}</p>
    <router-view />
  </main>
</template>
