// FFmpeg recipes that make every sound in SOUNDS from scratch (noise, tones and envelopes), so sound
// effects work with no download or key. Real recordings from Freesound replace them when a key is set.
// Each recipe is a -filter_complex graph that ends in [out]; ambient ones are made to loop without a seam.
import type { SoundId } from "./sounds";

export type SynthRecipe = { sec: number; graph: string };

const R = 48000;
/** A signal from a per-sample expression (t = seconds; random(n) = white noise from seed slot n). */
const ev = (expr: string, sec: number) => `aevalsrc='${expr}':s=${R}:d=${sec}`;
const noise = (color: "white" | "pink" | "brown", amp: number, sec: number) => `anoisesrc=c=${color}:r=${R}:a=${amp}:d=${sec}`;
/** Mixes labelled parts (already ending in [p0], [p1] ...) into [out]. */
const mix = (parts: string[]) =>
  `${parts.map((p, i) => `${p}[p${i}]`).join(";")};${parts.map((_, i) => `[p${i}]`).join("")}amix=inputs=${parts.length}:normalize=0:duration=longest[out]`;
const one = (part: string) => `${part}[out]`;
const WHITE = "(random(0)*2-1)";

export const SYNTH: Record<SoundId, SynthRecipe> = {
  // ---- ambient (12 s loops) ----
  rain: {
    sec: 12,
    graph: mix([
      `${noise("pink", 0.5, 12)},highpass=f=600,lowpass=f=9000`,
      `${ev("if(lt(random(1),0.0012),(random(2)-0.5)*1.6,0)", 12)},highpass=f=1800,lowpass=f=7000`,
    ]),
  },
  "heavy-rain": {
    sec: 12,
    graph: mix([
      `${noise("white", 0.55, 12)},highpass=f=250,lowpass=f=6000`,
      `${noise("brown", 0.7, 12)},lowpass=f=350,tremolo=f=0.17:d=0.5`,
      `${ev("if(lt(random(1),0.003),(random(2)-0.5)*1.8,0)", 12)},highpass=f=1200,lowpass=f=6000`,
    ]),
  },
  wind: {
    sec: 12,
    graph: mix([
      `${noise("brown", 0.9, 12)},highpass=f=70,lowpass=f=550,volume='0.35+0.65*pow(sin(PI*t/6),2)':eval=frame`,
      `${noise("pink", 0.25, 12)},bandpass=f=900:w=300,volume='0.2+0.8*pow(sin(PI*t/4+1),4)':eval=frame`,
    ]),
  },
  birds: {
    sec: 12,
    graph: mix([
      `${ev("0.45*sin(2*PI*(3000*t+180*pow(mod(7*t,1),2)))*pow(sin(PI*mod(7*t,1)),2)*gt(sin(2*PI*t/3)*sin(2*PI*t/4+1),0.15)", 12)}`,
      `${ev("0.35*sin(2*PI*(4200*t-250*pow(mod(5*t,1),2)))*pow(sin(PI*mod(5*t,1)),2)*gt(sin(2*PI*t/6+2)*sin(2*PI*t/2),0.2)", 12)}`,
      `${noise("pink", 0.04, 12)},highpass=f=300`,
    ]),
  },
  night: {
    sec: 12,
    graph: mix([
      `${ev("0.3*sin(2*PI*4600*t)*gt(sin(2*PI*30*t),0)*lt(mod(t,0.8),0.3)", 12)}`,
      `${ev("0.2*sin(2*PI*5200*t)*gt(sin(2*PI*24*t),0)*lt(mod(t+0.35,1.2),0.4)", 12)}`,
      `${noise("brown", 0.08, 12)},lowpass=f=300`,
    ]),
  },
  traffic: {
    sec: 12,
    graph: mix([
      `${noise("brown", 0.8, 12)},lowpass=f=380,volume='0.6+0.4*pow(sin(PI*t/6),2)':eval=frame`,
      `${noise("pink", 0.2, 12)},bandpass=f=700:w=900,volume='0.3+0.7*pow(sin(PI*t/4),4)':eval=frame`,
      `${ev("0.12*(2*mod(95*t,1)-1)*pow(sin(PI*t/12),6)", 12)},lowpass=f=600`,
    ]),
  },
  crowd: {
    sec: 12,
    graph: mix([
      `${noise("pink", 0.6, 12)},bandpass=f=550:w=500,tremolo=f=4.3:d=0.6,tremolo=f=2.9:d=0.4`,
      `${noise("pink", 0.4, 12)},bandpass=f=1300:w=900,tremolo=f=6.1:d=0.55,tremolo=f=3.7:d=0.4`,
      `${noise("pink", 0.3, 12)},bandpass=f=2400:w=1200,tremolo=f=5.2:d=0.6`,
    ]),
  },
  room: {
    sec: 12,
    graph: mix([`${noise("brown", 0.5, 12)},lowpass=f=260,tremolo=f=12:d=0.12`, `${ev("0.05*sin(2*PI*100*t)+0.03*sin(2*PI*200*t)", 12)}`]),
  },
  waves: {
    sec: 12,
    graph: mix([
      `${noise("pink", 0.8, 12)},lowpass=f=1400,highpass=f=60,volume='0.15+0.85*pow(sin(PI*t/6),4)':eval=frame`,
      `${noise("white", 0.2, 12)},highpass=f=2500,volume='0.05+0.95*pow(sin(PI*t/6-0.4),8)':eval=frame`,
    ]),
  },
  fire: {
    sec: 12,
    graph: mix([
      `${noise("brown", 0.45, 12)},lowpass=f=220`,
      `${ev("if(lt(random(1),0.0025),(random(2)-0.5)*2*random(3),0)", 12)},highpass=f=900`,
      `${ev("if(lt(random(4),0.0004),(random(5)-0.5)*2,0)", 12)},bandpass=f=400:w=300`,
    ]),
  },
  sizzle: {
    sec: 12,
    graph: mix([
      `${noise("white", 0.35, 12)},highpass=f=2500,lowpass=f=11000,tremolo=f=8.5:d=0.35`,
      `${ev("if(lt(random(1),0.004),(random(2)-0.5)*1.5,0)", 12)},highpass=f=3000`,
    ]),
  },
  clock: {
    sec: 12,
    graph: one(
      `${ev("0.8*sin(2*PI*2600*t)*exp(-350*mod(t,1))+0.55*sin(2*PI*1900*t)*exp(-350*mod(t+0.5,1))", 12)},highpass=f=600`,
    ),
  },
  heartbeat: {
    sec: 12,
    graph: one(`${ev("0.95*sin(2*PI*52*t)*(exp(-22*mod(t,0.8))+0.75*exp(-22*mod(t+0.58,0.8)))", 12)},lowpass=f=160`),
  },

  // ---- spot (played once) ----
  thunder: {
    sec: 5,
    graph: mix([
      `${noise("brown", 1, 5)},lowpass=f=280,volume='exp(-0.8*t)*(0.7+0.3*sin(2*PI*1.7*t))':eval=frame`,
      `${ev(`${WHITE}*exp(-7*t)`, 5)},highpass=f=1200,lowpass=f=6000`,
    ]),
  },
  knock: {
    sec: 1.1,
    graph: one(
      `${ev("(sin(2*PI*170*t)+0.6*sin(2*PI*410*t)+0.4*(random(0)*2-1))*(exp(-45*t)+gte(t,0.24)*exp(-45*(t-0.24))+gte(t,0.48)*exp(-45*(t-0.48)))", 1.1)},lowpass=f=1800`,
    ),
  },
  "door-slam": {
    sec: 1.4,
    graph: mix([`${ev(`${WHITE}*exp(-14*t)`, 1.4)},lowpass=f=900`, `${ev("1.2*sin(2*PI*58*t)*exp(-9*t)", 1.4)}`]),
  },
  doorbell: {
    sec: 2.6,
    graph: one(
      `${ev("0.6*(sin(2*PI*659*t)+0.3*sin(2*PI*1318*t))*exp(-2.4*t)+gte(t,0.55)*0.6*(sin(2*PI*523*t)+0.3*sin(2*PI*1046*t))*exp(-2.4*(t-0.55))", 2.6)}`,
    ),
  },
  footsteps: {
    sec: 2.8,
    graph: one(`${ev(`${WHITE}*exp(-32*mod(t,0.46))*lt(t,2.6)`, 2.8)},lowpass=f=850,highpass=f=70`),
  },
  "phone-ring": {
    sec: 4.4,
    graph: one(`${ev("0.32*(sin(2*PI*440*t)+sin(2*PI*480*t))*lt(mod(t,2.8),1.5)*gt(sin(2*PI*20*t),-0.2)", 4.4)}`),
  },
  whoosh: {
    sec: 0.8,
    graph: mix([
      `${ev(`${WHITE}*pow(sin(PI*t/0.8),3)`, 0.8)},bandpass=f=900:w=1400`,
      `${ev(`${WHITE}*pow(sin(PI*t/0.8),6)`, 0.8)},highpass=f=2500`,
    ]),
  },
  boing: {
    sec: 1.2,
    graph: one(`${ev("0.8*sin(2*PI*(170*t+45*t*t)+6*sin(2*PI*9*t))*exp(-2.6*t)", 1.2)}`),
  },
  pop: { sec: 0.3, graph: one(`${ev("0.9*sin(2*PI*(300*t+5000*t*t))*exp(-35*t)", 0.3)}`) },
  ding: {
    sec: 2,
    graph: one(`${ev("0.6*sin(2*PI*1568*t)*exp(-3*t)+0.3*sin(2*PI*3136*t)*exp(-5*t)+0.15*sin(2*PI*4704*t)*exp(-7*t)", 2)}`),
  },
  cash: {
    sec: 1.6,
    graph: mix([
      `${ev("0.5*sin(2*PI*2093*t)*exp(-4*t)+gte(t,0.12)*0.5*sin(2*PI*2637*t)*exp(-4*(t-0.12))", 1.6)}`,
      `${ev(`${WHITE}*exp(-9*t)*0.5`, 1.6)},highpass=f=3000`,
    ]),
  },
  magic: {
    sec: 1.8,
    graph: one(
      `${ev("0.3*(sin(2*PI*2093*t)*exp(-5*t)+gte(t,0.1)*sin(2*PI*2637*t)*exp(-5*(t-0.1))+gte(t,0.2)*sin(2*PI*3136*t)*exp(-5*(t-0.2))+gte(t,0.3)*sin(2*PI*4186*t)*exp(-5*(t-0.3))+gte(t,0.4)*sin(2*PI*5274*t)*exp(-5*(t-0.4)))", 1.8)},aecho=0.8:0.6:120:0.4`,
    ),
  },
  crash: {
    sec: 2,
    graph: mix([
      `${ev(`${WHITE}*exp(-3.5*t)`, 2)},highpass=f=300`,
      `${ev("0.3*(sin(2*PI*523*t)+sin(2*PI*787*t)+sin(2*PI*1231*t))*exp(-4*t)+gte(t,0.15)*0.25*sin(2*PI*911*t)*exp(-5*(t-0.15))", 2)}`,
    ]),
  },
  "glass-break": {
    sec: 1.6,
    graph: mix([
      `${ev(`${WHITE}*exp(-7*t)`, 1.6)},highpass=f=3000`,
      `${ev("0.25*(sin(2*PI*3520*t)*exp(-12*t)+gte(t,0.08)*sin(2*PI*4980*t)*exp(-12*(t-0.08))+gte(t,0.21)*sin(2*PI*4180*t)*exp(-14*(t-0.21))+gte(t,0.35)*sin(2*PI*5600*t)*exp(-14*(t-0.35))+gte(t,0.5)*sin(2*PI*3900*t)*exp(-16*(t-0.5)))", 1.6)}`,
    ]),
  },
  splash: {
    sec: 1.6,
    graph: mix([
      `${ev(`${WHITE}*(1-exp(-50*t))*exp(-4*t)`, 1.6)},lowpass=f=3500,highpass=f=150`,
      `${ev("0.3*sin(2*PI*(600*t+900*t*t))*exp(-10*mod(t,0.23))*gt(t,0.3)*lt(t,1.2)", 1.6)}`,
    ]),
  },
  "car-horn": {
    sec: 1.1,
    graph: one(`${ev("0.28*(2*mod(415*t,1)-1+2*mod(494*t,1)-1)*lt(mod(t,0.5),0.32)*lt(t,1)", 1.1)},lowpass=f=2500`),
  },
  punch: {
    sec: 0.6,
    graph: mix([`${ev("1.1*sin(2*PI*70*t)*exp(-16*t)", 0.6)}`, `${ev(`${WHITE}*exp(-55*t)`, 0.6)},lowpass=f=2500`]),
  },
  slip: {
    sec: 0.9,
    graph: one(`${ev("0.6*sin(2*PI*(1600*t-700*t*t))*(1-exp(-40*t))*lt(t,0.85)*(1-pow(t/0.85,4))", 0.9)}`),
  },
  applause: {
    sec: 3.2,
    graph: mix([
      `${ev("if(lt(random(1),0.012),random(2)*2-1,0)", 3.2)},bandpass=f=1500:w=2000,volume='min(1,t*4)*min(1,(3.2-t)*1.2)':eval=frame`,
      `${noise("pink", 0.15, 3.2)},highpass=f=900,volume='min(1,t*4)*min(1,(3.2-t)*1.2)':eval=frame`,
    ]),
  },
  "sad-trombone": {
    sec: 2.6,
    graph: one(
      `${ev("0.35*(between(t,0,0.42)*(2*mod(233*t,1)-1)+between(t,0.45,0.87)*(2*mod(220*t,1)-1)+between(t,0.9,1.32)*(2*mod(208*t,1)-1)+between(t,1.35,2.5)*(2*mod(196*t+0.6*sin(2*PI*6*t),1)-1)*(1-(t-1.35)/1.2))", 2.6)},lowpass=f=1300`,
    ),
  },
  "dun-dun": {
    sec: 2.6,
    graph: one(
      `${ev("0.4*(between(t,0,0.3)*(2*mod(147*t,1)-1)*exp(-3*t)+between(t,0.4,0.7)*(2*mod(139*t,1)-1)*exp(-3*(t-0.4))+between(t,0.8,2.6)*(2*mod(117*t,1)-1)*exp(-1.4*(t-0.8)))", 2.6)},lowpass=f=900,aecho=0.8:0.5:90:0.35`,
    ),
  },
};
