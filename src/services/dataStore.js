import { isSupabaseConfigured } from '../lib/supabase.js';
import { loadWorkspaceData } from './workspace.js';
import * as auth from './auth.js';
import * as clients from './clients.js';
import * as projects from './projects.js';
import * as tasks from './tasks.js';
import * as timeEntries from './timeEntries.js';
import * as notifications from './notifications.js';

export const isDemoMode = () => !isSupabaseConfigured();

export const dataStore = {
  mode: () => isDemoMode() ? 'demo' : 'supabase',
  initialize: loadWorkspaceData,
  refresh: loadWorkspaceData,
  auth,
  clients,
  projects,
  tasks,
  timeEntries,
  notifications,
};
