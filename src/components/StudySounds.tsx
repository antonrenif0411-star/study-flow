import { useEffect, useMemo, useRef, useState } from "react";
import {
  CloudRain,
  Headphones,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
  Wind,
} from "lucide-react";

type ChannelId = "rain" | "brownNoise" | "binaural" | "wind" | "ambientPad";

interface SoundChannel {
  id: ChannelId;
  name: string;
  subtitle: string;
  icon: typeof CloudRain;
}

const CHANNELS: SoundChannel[] = [
  {
    id: "rain",
    name: "Soft Rain",
    subtitle: "Gentle filtered rainfall for deep reading",
    icon: CloudRain,
  },
  {
    id: "brownNoise",
    name: "Warm Brown Noise",
    subtitle: "Low-frequency rumble that masks distractions",
    icon: Waves,
  },
  {
    id: "binaural",
    name: "Focus Alpha Hum",
    subtitle: "Smooth 10 Hz modulated concentration tone",
    icon: Headphones,
  },
  {
    id: "wind",
    name: "Library Breeze",
    subtitle: "Soft modulated air flow texture",
    icon: Wind,
  },
  {
    id: "ambientPad",
    name: "Calm Study Drone",
    subtitle: "Warm harmonic fifth interval pad",
    icon: Sparkles,
  },
];

const PRESETS: Array<{
  label: string;
  description: string;
  levels: Record<ChannelId, number>;
}> = [
  {
    label: "Deep Focus",
    description: "Warm Brown Noise + Soft Rain",
    levels: { rain: 38, brownNoise: 55, binaural: 15, wind: 0, ambientPad: 0 },
  },
  {
    label: "Night Reading",
    description: "Light Rain + Library Breeze + Pad",
    levels: { rain: 45, brownNoise: 15, binaural: 0, wind: 25, ambientPad: 28 },
  },
  {
    label: "Exam Sprint",
    description: "Alpha Hum + Steady Brown Noise",
    levels: { rain: 0, brownNoise: 50, binaural: 35, wind: 0, ambientPad: 15 },
  },
];

interface ChannelNodes {
  gain: GainNode;
  stop: () => void;
}

function createNoiseBuffer(ctx: AudioContext, seconds = 3, brown = false): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * seconds;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);
  let lastOut = 0;
  for (let i = 0; i < length; i += 1) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      lastOut = (lastOut + 0.02 * white) / 1.02;
      data[i] = lastOut * 3.2;
    } else {
      data[i] = white * 0.5;
    }
  }
  return buffer;
}

function buildChannel(
  ctx: AudioContext,
  masterGain: GainNode,
  id: ChannelId,
  initialLevel: number
): ChannelNodes {
  const gain = ctx.createGain();
  gain.gain.value = (initialLevel / 100) * 0.45;
  gain.connect(masterGain);

  if (id === "rain" || id === "brownNoise" || id === "wind") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, 4, id === "brownNoise");
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    if (id === "rain") {
      filter.type = "bandpass";
      filter.frequency.value = 1100;
      filter.Q.value = 0.7;
    } else if (id === "brownNoise") {
      filter.type = "lowpass";
      filter.frequency.value = 340;
    } else {
      filter.type = "bandpass";
      filter.frequency.value = 520;
      filter.Q.value = 1.6;
    }

    let lfo: OscillatorNode | null = null;
    if (id === "wind") {
      lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.value = 0.14;
      lfoGain.gain.value = 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
    }

    src.connect(filter);
    filter.connect(gain);
    src.start();

    return {
      gain,
      stop: () => {
        try {
          src.stop();
          lfo?.stop();
        } catch {
          // ignore already stopped
        }
      },
    };
  }

  if (id === "binaural") {
    const oscLeft = ctx.createOscillator();
    const oscRight = ctx.createOscillator();
    oscLeft.type = "sine";
    oscRight.type = "sine";
    oscLeft.frequency.value = 200;
    oscRight.frequency.value = 210; // 10 Hz alpha beat

    const subGain = ctx.createGain();
    subGain.gain.value = 0.28;
    oscLeft.connect(subGain);
    oscRight.connect(subGain);
    subGain.connect(gain);

    oscLeft.start();
    oscRight.start();
    return {
      gain,
      stop: () => {
        try {
          oscLeft.stop();
          oscRight.stop();
        } catch {
          // ignore
        }
      },
    };
  }

  // ambientPad
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = "triangle";
  osc2.type = "sine";
  osc1.frequency.value = 146.83; // D3
  osc2.frequency.value = 220.0; // A3

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 480;

  const subGain = ctx.createGain();
  subGain.gain.value = 0.22;

  osc1.connect(filter);
  osc2.connect(filter);
  filter.connect(subGain);
  subGain.connect(gain);

  osc1.start();
  osc2.start();
  return {
    gain,
    stop: () => {
      try {
        osc1.stop();
        osc2.stop();
      } catch {
        // ignore
      }
    },
  };
}

export default function StudySounds() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [masterVolume, setMasterVolume] = useState(75);
  const [levels, setLevels] = useState<Record<ChannelId, number>>({
    rain: 40,
    brownNoise: 45,
    binaural: 0,
    wind: 0,
    ambientPad: 20,
  });

  const ctxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);
  const channelsRef = useRef<Partial<Record<ChannelId, ChannelNodes>>>({});

  const activeCount = useMemo(
    () => Object.values(levels).filter((v) => v > 0).length,
    [levels]
  );

  function stopAudioEngine() {
    Object.values(channelsRef.current).forEach((ch) => ch?.stop());
    channelsRef.current = {};
    if (ctxRef.current) {
      void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
    }
    masterGainRef.current = null;
  }

  useEffect(() => {
    return () => {
      stopAudioEngine();
    };
  }, []);

  useEffect(() => {
    if (!isPlaying || !ctxRef.current || !masterGainRef.current) return;
    const targetMaster = isMuted ? 0 : masterVolume / 100;
    masterGainRef.current.gain.setTargetAtTime(
      targetMaster,
      ctxRef.current.currentTime,
      0.06
    );
  }, [masterVolume, isMuted, isPlaying]);

  useEffect(() => {
    if (!isPlaying || !ctxRef.current) return;
    const now = ctxRef.current.currentTime;
    (Object.keys(levels) as ChannelId[]).forEach((id) => {
      const node = channelsRef.current[id];
      if (node) {
        node.gain.gain.setTargetAtTime((levels[id] / 100) * 0.45, now, 0.06);
      }
    });
  }, [levels, isPlaying]);

  function startAudioEngine(nextLevels = levels) {
    stopAudioEngine();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = isMuted ? 0 : masterVolume / 100;
    masterGain.connect(ctx.destination);

    ctxRef.current = ctx;
    masterGainRef.current = masterGain;

    (Object.keys(nextLevels) as ChannelId[]).forEach((id) => {
      channelsRef.current[id] = buildChannel(ctx, masterGain, id, nextLevels[id]);
    });
    setIsPlaying(true);
  }

  function handleTogglePlay() {
    if (isPlaying) {
      stopAudioEngine();
      setIsPlaying(false);
    } else {
      startAudioEngine(levels);
    }
  }

  function handleApplyPreset(presetLevels: Record<ChannelId, number>) {
    setLevels(presetLevels);
    if (!isPlaying) {
      startAudioEngine(presetLevels);
    }
  }

  return (
    <div className="space-y-6">
      {/* Master Soundscape Controller */}
      <div className="frosted-panel rounded-3xl p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl shadow-md transition-all ${
                isPlaying
                  ? "bg-[#16866A] text-white hover:bg-[#126F58] dark:bg-[#42C99A] dark:text-[#171C1B]"
                  : "bg-[#DCEBE2] text-[#16866A] hover:bg-[#16866A] hover:text-white dark:bg-[#344B40] dark:text-[#42C99A] dark:hover:bg-[#42C99A] dark:hover:text-[#171C1B]"
              }`}
              aria-label={isPlaying ? "Pause study sounds" : "Play study sounds"}
            >
              {isPlaying ? (
                <Pause className="h-6 w-6" />
              ) : (
                <Play className="ml-0.5 h-6 w-6" />
              )}
            </button>
            <div>
              <h2 className="text-lg font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                {isPlaying ? "Focus Soundscape Playing" : "Ambient Sound Mixer"}
              </h2>
              <p className="mt-0.5 text-xs text-[#5D6B67] tabular-nums dark:text-[#9DB0AA]">
                {activeCount} active layers &middot; Master {isMuted ? "Muted" : `${masterVolume}%`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:min-w-[260px]">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? "Unmute soundscape" : "Mute soundscape"}
              className="rounded-xl border border-[#DCEBE2] bg-[#F7F8F5] p-2.5 text-[#252B2A] transition-colors hover:border-[#16866A] dark:border-[#344B40] dark:bg-[#171C1B] dark:text-[#F1F4F2]"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-rose-500" />
              ) : (
                <Volume2 className="h-4 w-4 text-[#16866A] dark:text-[#42C99A]" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={masterVolume}
              onChange={(e) => {
                setMasterVolume(Number(e.target.value));
                if (isMuted) setIsMuted(false);
              }}
              aria-label="Master volume"
              className="h-2 w-full cursor-pointer accent-[#16866A] dark:accent-[#42C99A]"
            />
            <span className="w-10 text-right text-xs font-bold text-[#252B2A] tabular-nums dark:text-[#F1F4F2]">
              {masterVolume}%
            </span>
          </div>
        </div>

        {/* Presets */}
        <div className="mt-6 border-t border-[#DCEBE2]/70 pt-5 dark:border-[#344B40]/50">
          <div className="mb-3 flex items-center gap-2 text-xs font-semibold text-[#5D6B67] dark:text-[#9DB0AA]">
            <Sliders className="h-3.5 w-3.5" />
            <span>Quick Study Presets</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => handleApplyPreset(preset.levels)}
                className="rounded-2xl border border-[#DCEBE2] bg-[#F7F8F5] px-4 py-3 text-left transition-all hover:border-[#16866A] hover:bg-[#DCEBE2]/40 dark:border-[#344B40] dark:bg-[#171C1B] dark:hover:border-[#42C99A] dark:hover:bg-[#344B40]/40"
              >
                <p className="text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                  {preset.label}
                </p>
                <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                  {preset.description}
                </p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Individual Sound Channels */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {CHANNELS.map((channel) => {
          const Icon = channel.icon;
          const level = levels[channel.id];
          const isActive = level > 0;
          return (
            <div
              key={channel.id}
              className="frosted-panel flex flex-col justify-between rounded-3xl p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                      isActive
                        ? "bg-[#DCEBE2] text-[#16866A] dark:bg-[#344B40] dark:text-[#42C99A]"
                        : "bg-[#F7F8F5] text-[#5D6B67] dark:bg-[#171C1B] dark:text-[#9DB0AA]"
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#252B2A] dark:text-[#F1F4F2]">
                      {channel.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#5D6B67] dark:text-[#9DB0AA]">
                      {channel.subtitle}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-bold text-[#16866A] tabular-nums dark:text-[#42C99A]">
                  {level}%
                </span>
              </div>

              <div className="mt-4 flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={level}
                  onChange={(e) =>
                    setLevels((prev) => ({
                      ...prev,
                      [channel.id]: Number(e.target.value),
                    }))
                  }
                  aria-label={`${channel.name} volume`}
                  className="h-2 w-full cursor-pointer accent-[#16866A] dark:accent-[#42C99A]"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
