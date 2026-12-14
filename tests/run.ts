// Run in one process: avoids loader child-process differences across Node 22–26.
import './rules.test';
import './ai.test';
import './living.test';
import './combat-update.test';
import './provider-update.test';

import './overworld.test';
