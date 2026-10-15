import {Config} from '@remotion/cli/config';
// PNG frames + bt709 encode. Remotion's default (jpeg, default colour space)
// writes yuvj420p / bt470bg / pc = BT.601 full range; the delivery mux then
// stamped bt709 tags on BT.601 data (V +0.3, SAT +0.2: warmer/brighter than the
// approved cut). Rendering bt709 from the start removes the mismatch.
Config.setVideoImageFormat('png');
Config.setColorSpace('bt709');
Config.overrideWebpackConfig((c) => c);
