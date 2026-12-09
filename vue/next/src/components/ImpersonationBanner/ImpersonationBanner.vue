<template>
  <!--
    STUB (03-08): render-nothing placeholder (the real banner is v-if on the token's
    impersonator_owner claim, so rendering nothing is parity for a normal session) with the real
    root element/class so Layout resolves it with no [Vue warn]. 03-09 replaces this with the real
    ImpersonationBanner (JWT decode, MM:SS countdown, beforeUnmount interval cleanup, exit()).
  -->
  <div v-if="false" class="impersonation-banner" />
</template>

<script>
export default {
  name: 'ImpersonationBanner',
};
</script>
