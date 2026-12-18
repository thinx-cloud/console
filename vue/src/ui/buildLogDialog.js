// The one way a page opens the build-log dialog (DEV-03).
//
// Exactly one BuildLogDialog exists in the app: the instance Notifications.vue hosts in the header
// (the frozen parity check asserts a single dialog per page). Devices and Device Detail therefore
// never mount their own copy. They call openBuildLog({ build_id }), which records a request in the
// shared reactive state below, and the hosted dialog watches `seq` and opens on that build.
//
// Only the build_id is carried (D-15), and the shared hasBuildLog predicate decides whether there
// is anything to open: a build without a non-empty string build_id changes nothing and sends no
// request. `seq` counts requests, so asking for the same build twice opens the dialog twice.
import { reactive } from 'vue';
import { hasBuildLog } from '@/utils/buildLog.js';

export const buildLogRequest = reactive({ seq: 0, build: null });

// Returns true when a request was recorded.
export function openBuildLog(build) {
  if (!hasBuildLog(build)) return false;
  buildLogRequest.build = { build_id: build.build_id };
  buildLogRequest.seq += 1;
  return true;
}
