<template>
  <li v-if="!childrenLinks && isHeader" :class="{headerLink: true, className}">
    <router-link :to="link" class="sidebar-link" :data-cy="dataCy">
      <span class="icon">
        <i :class="fullIconName"></i>
      </span>
      {{header}} <sup v-if="label" :class="'text-' + labelColor" class="headerLabel">{{label}}</sup>
      <b-badge v-if="badge" class="badge rounded-f" variant="primary" pill>{{badge}}</b-badge>
    </router-link>
  </li>
  <li v-else-if="childrenLinks" :class="{headerLink: true, className}">
    <div>
      <!-- Settings has no route of its own; it is a collapse toggle (not a <router-link to="">,
           which would warn under the fail-on-[Vue warn] oracle). -->
      <a href="#" class="d-flex sidebar-link" :data-cy="dataCy" @click.prevent="togglePanelCollapse">
        <span class="icon">
          <i :class="fullIconName"></i>
        </span>
        {{header}} <sup v-if="label" :class="'text-' + labelColor" class="ms-1 headerLabel">{{label}}</sup>
        <div :class="{caretWrapper: true, carretActive: isActive}">
          <i class="fi flaticon-arrow-down" />
        </div>
      </a>
    </div>
    <b-collapse :id="'collapse' + index" :visible="isActive">
      <ul class="sub-menu">
        <NavLink class="nav-link-nested" v-for="child in childrenLinks"
          :activeItem="activeItem"
          :header="child.header"
          :index="child.index"
          :link="child.link"
          :childrenLinks="child.childrenLinks"
          :dataCy="child.dataCy"
          :key="child.link"
        />
      </ul>
    </b-collapse>
  </li>
  <li v-else>
    <router-link :to="index !== 'menu' && link" :data-cy="dataCy">
      {{header}} <sup v-if="label" :class="'text-' + labelColor" class="headerLabel">{{label}}</sup>
    </router-link>
  </li>
</template>

<script>
import { mapActions } from 'pinia';
import { useLayoutStore } from '@/stores/layout.js';

export default {
  name: 'NavLink',
  props: {
    badge: { type: String, dafault: '' },
    header: { type: String, default: '' },
    iconName: { type: String, default: '' },
    headerLink: { type: String, default: '' },
    link: { type: String, default: '' },
    childrenLinks: { type: Array, default: null },
    className: { type: String, default: '' },
    isHeader: { type: Boolean, default: false },
    deep: { type: Number, default: 0 },
    activeItem: { type: String, default: '' },
    label: { type: String },
    labelColor: { type: String, default: 'warning' },
    index: { type: String },
    dataCy: { type: String, default: '' },
  },
  data() {
    return {
      // Local open/closed state for the expandable section. Vue 2 gated isActive on
      // `activeItem.includes(index)`, which is never true for index="settings" (no route
      // contains that token), so the frozen submenu never expanded on click; the click
      // boolean drives it here (03-08 deviation, Rule 1 — the submenu must expand).
      headerLinkWasClicked: false,
    };
  },
  methods: {
    ...mapActions(useLayoutStore, ['changeSidebarActive']),
    togglePanelCollapse() {
      this.headerLinkWasClicked = !this.headerLinkWasClicked;
    },
  },
  computed: {
    fullIconName() {
      return `fi ${this.iconName}`;
    },
    isActive() {
      // Expanded by click, or auto-open when the active route matches this section's index.
      return this.headerLinkWasClicked
        || !!(this.activeItem && this.index && String(this.activeItem).includes(this.index));
    },
  },
};
</script>

<style src="./NavLink.scss" lang="scss" scoped />
