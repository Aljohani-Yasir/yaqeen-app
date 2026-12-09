'use strict';
/* Yaqeen web version: stands in for the Android bridge (window.YaqeenNative) so the same
   screens (app.js) read the UCA202 in a browser.
   - Echo cancellation, noise suppression and auto gain are turned off in getUserMedia.
   - The UCA202 ("USB Audio CODEC") is picked automatically when it is plugged in.
   - Left channel, 4th-order band-pass, 10 ms frames (min, max, RMS) every 50 ms: the same
     processing as AudioEngine.kt in the APK.
   Open the page with #preview to use the simulated signal instead of a sensor. */
(function () {
  if (location.hash === '#preview') return;
  const md = navigator.mediaDevices;
  if (!md || !md.getUserMedia || !window.AudioContext || !window.isSecureContext) return;

  const USB_RE = /usb|codec|uca|behringer/i;
  let ctx = null, stream = null, src = null, node = null, track = null;
  let running = false, busy = false, band = [150, 4000];
  let info = { usb: false, usbName: '', unprocessed: true, running: false, sampleRate: 48000, channels: 1, source: '' };

  const send = m => { try { window.YQ && window.YQ.onNative(m); } catch (e) {} };

  const WORKLET = `
  class Bq { constructor(){ this.b0=1; this.b1=0; this.b2=0; this.a1=0; this.a2=0; this.x1=0; this.x2=0; this.y1=0; this.y2=0; this.by=true; }
    set(hp,f,fs){ if(f<=0||f>=fs/2*0.98){this.by=true;return;} this.by=false; const w=2*Math.PI*f/fs, al=Math.sin(w)/(2*Math.SQRT1_2), c=Math.cos(w), a0=1+al;
      if(hp){this.b0=(1+c)/2/a0;this.b1=-(1+c)/a0;this.b2=(1+c)/2/a0;} else {this.b0=(1-c)/2/a0;this.b1=(1-c)/a0;this.b2=(1-c)/2/a0;}
      this.a1=-2*c/a0; this.a2=(1-al)/a0; }
    p(x){ if(this.by) return x; const y=this.b0*x+this.b1*this.x1+this.b2*this.x2-this.a1*this.y1-this.a2*this.y2; this.x2=this.x1; this.x1=x; this.y2=this.y1; this.y1=y; return y; } }
  class Frames extends AudioWorkletProcessor {
    constructor(){ super(); this.fs=sampleRate; this.len=Math.round(sampleRate/100); this.i=0; this.mn=0; this.mx=0; this.sum=0; this.clip=0; this.batch=[];
      this.f=[new Bq(),new Bq(),new Bq(),new Bq()]; this.setBand(150,4000);
      this.port.onmessage=e=>{ if(e.data&&e.data.band) this.setBand(e.data.band[0], e.data.band[1]); }; }
    setBand(hp,lp){ this.f[0].set(true,hp,this.fs); this.f[1].set(true,hp,this.fs); this.f[2].set(false,lp,this.fs); this.f[3].set(false,lp,this.fs); }
    process(inputs){
      const ch=inputs[0]&&inputs[0][0]; if(!ch) return true;
      for(let k=0;k<ch.length;k++){
        const raw=ch[k]; if(raw>=0.976||raw<=-0.976) this.clip++;
        const y=this.f[3].p(this.f[2].p(this.f[1].p(this.f[0].p(raw))));
        if(y<this.mn) this.mn=y; if(y>this.mx) this.mx=y; this.sum+=y*y;
        if(++this.i>=this.len){
          this.batch.push([Math.round(this.mn*1e4)/1e4, Math.round(this.mx*1e4)/1e4, Math.round(Math.sqrt(this.sum/this.len)*1e5)/1e5]);
          this.i=0; this.mn=0; this.mx=0; this.sum=0;
          if(this.batch.length>=5){ this.port.postMessage({f:this.batch, clip:this.clip}); this.batch=[]; this.clip=0; }
        }
      }
      return true;
    } }
  registerProcessor('yaqeen-frames', Frames);`;

  async function pickDevice() {
    const list = (await md.enumerateDevices()).filter(d => d.kind === 'audioinput');
    return list.find(d => USB_RE.test(d.label)) || null;
  }

  async function open() {
    busy = true;
    try {
      const base = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 2 }, sampleRate: { ideal: 48000 } };
      stream = await md.getUserMedia({ audio: base });
      const usb = await pickDevice();
      if (usb && stream.getAudioTracks()[0].getSettings().deviceId !== usb.deviceId) {
        stream.getTracks().forEach(t => t.stop());
        stream = await md.getUserMedia({ audio: Object.assign({}, base, { deviceId: { exact: usb.deviceId } }) });
      }
      track = stream.getAudioTracks()[0];
      const st = track.getSettings ? track.getSettings() : {};
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' });
        const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
        await ctx.audioWorklet.addModule(url);
      }
      await ctx.resume();
      src = ctx.createMediaStreamSource(stream);
      node = new AudioWorkletNode(ctx, 'yaqeen-frames', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit', channelInterpretation: 'discrete' });
      node.port.onmessage = e => { if (running) send({ t: 'audio', f: e.data.f, clip: e.data.clip, dev: track ? track.label : '' }); };
      node.port.postMessage({ band });
      src.connect(node);
      const off = st.echoCancellation === false && st.noiseSuppression === false && st.autoGainControl === false;
      info = { usb: !!usb || USB_RE.test(track.label), usbName: track.label || '', unprocessed: off, running: false, sampleRate: ctx.sampleRate,
        channels: st.channelCount || 1, source: 'Web Audio · ' + (off ? 'processing off' : 'processing could not be fully turned off') };
      busy = false;
      send({ t: 'perm', mic: true });
    } catch (e) {
      busy = false; close();
      send({ t: 'perm', mic: false });
    }
  }

  function close() {
    running = false; info.running = false;
    try { src && src.disconnect(); } catch (e) {}
    try { node && node.disconnect(); } catch (e) {}
    if (stream) stream.getTracks().forEach(t => t.stop());
    src = node = stream = track = null;
    if (ctx) ctx.suspend().catch(() => {});
  }

  let wake = null;
  window.YaqeenNative = {
    info() { return JSON.stringify(Object.assign({}, info, { running })); },
    start() {
      if (stream && node) { running = true; info.running = true; return JSON.stringify(Object.assign({ ok: true }, info)); }
      if (!busy) open();
      return JSON.stringify({ ok: false, reason: 'permission' });
    },
    stop() { close(); },
    setBand(hp, lp) { band = [+hp, +lp]; if (node) node.port.postMessage({ band }); },
    share() { throw new Error('use the browser share'); },
    openUrl(u) { window.open(u, '_blank', 'noopener'); },
    vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} },
    keepScreenOn(on) {
      try {
        if (on && !wake && navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {});
        if (!on && wake) { wake.release(); wake = null; }
      } catch (e) {}
    },
    version() { return 'web'; }
  };

  async function announce() {
    try {
      const usb = await pickDevice();
      if (usb) { info.usb = true; info.usbName = usb.label; } else if (!running) { info.usb = false; }
      send(Object.assign({ t: 'devices' }, info));
    } catch (e) {}
  }
  md.addEventListener && md.addEventListener('devicechange', announce);
  addEventListener('load', () => setTimeout(announce, 300));
})();
