// Frames between a composition frame index and the frame OffthreadVideo actually
// draws on a cut. Remotion 3.x/early 4.x drew the source frame one composition
// frame late on exact boundaries, so this was 1. Re-measured 03/12/2026 on
// Remotion 4.0.482 with every overlay and the camera off: the rendered picture
// changes on the SAME frame as cut.mp4 on 8 of 8 cuts, so it is 0. With 1, every
// cut-bound overlay, the hard zoom step and the caption windows landed one frame
// after the cut (a frame of the new take at the old zoom).
// Re-measure after a Remotion upgrade: helpers/video_lag_check.py <remotion dir>.
export const VIDEO_LAG = 0;
