import type React from 'react';
import type {StageComponentProps} from '../../Stage';
import {Bars} from './Bars';
import {Coins} from './Coins';
import {Nodes} from './Nodes';
import {Numeral} from './Numeral';
import {Model} from './Model';

// Registry: component name (edit-data stage[].component) → component.
export const THREE_COMPONENTS: Record<string, React.FC<StageComponentProps>> = {
  bars: Bars,
  coins: Coins,
  nodes: Nodes,
  numeral: Numeral,
  model: Model,
};
