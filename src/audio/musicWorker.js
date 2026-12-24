// 곡 만들기 일꾼: 게임 화면과 따로 돌아 곡을 만드는 동안에도 화면이 끊기지 않음.
import { renderTrack } from './musicSynth.js';

self.onmessage = ({ data }) => {
  try {
    const { L, R } = renderTrack(data.track, data.opts);
    self.postMessage({ L, R }, [L.buffer, R.buffer]);
  } catch (err) {
    self.postMessage({ error: String(err) });
  }
};
