import { mount, unmount } from 'svelte';
import type { mountPanel as HostMount } from '../../../public/invite-view.js';
import Panel from './Panel.svelte';

export const mountPanel: typeof HostMount = (target, options) => {
  const panel = mount(Panel, { target, props: { options } });
  return () => { void unmount(panel); };
};
