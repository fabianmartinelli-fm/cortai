import type React from 'react';
import type {StageComponentProps} from '../../Stage';
import {PinnedComment} from './pinnedComment';
import {GlassCard} from './glassCard';
import {Gauge} from './gauge';
import {Checklist} from './checklist';
import {ChatInput} from './chatInput';
import {Phone} from './phone';
import {Badge} from './badge';
import {SceneText} from './sceneText';
import {MediaPanel} from './mediaPanel';
import {HeroWord} from './heroWord';
import {GlassLight} from './glassLight';
import {TitleCard} from './titleCard';

// Registry: component name (edit-data stage[].component) → component.
export const UI_COMPONENTS: Record<string, React.FC<StageComponentProps>> = {
  pinnedComment: PinnedComment,
  glassCard: GlassCard,
  gauge: Gauge,
  checklist: Checklist,
  chatInput: ChatInput,
  phone: Phone,
  badge: Badge,
  sceneText: SceneText,
  mediaPanel: MediaPanel,
  heroWord: HeroWord,
  glassLight: GlassLight,
  titleCard: TitleCard,
};
