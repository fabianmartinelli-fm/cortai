import type React from 'react';
import type {StageComponentProps} from '../../Stage';
import {Curve} from './curve';
import {Flow} from './flow';
import {Counter} from './counter';
import {Matrix} from './matrix';
import {Callouts} from './callouts';
import {Ruler} from './ruler';

// Registry: component name (edit-data stage[].component) → component.
export const INFO_COMPONENTS: Record<string, React.FC<StageComponentProps>> = {
  curve: Curve,
  flow: Flow,
  counter: Counter,
  matrix: Matrix,
  callouts: Callouts,
  ruler: Ruler,
};
