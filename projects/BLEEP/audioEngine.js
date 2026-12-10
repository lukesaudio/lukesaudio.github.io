// Words to Sounds - mixed-metre Tone.js engine.
// Requires Tone.js 14.x and existing HTML controls/transport elements.
// Every segment has its own .time-signature selector.
// Quarter note = one beat in playNote(frequency, beats), including /8 bars.
// Student code is parsed as supported musical instructions, never eval'd.
(() => {
    'use strict';

    const MAX_NOTES = 32;
    const SIGNATURES = new Set(['3/4', '4/4', '5/4', '6/8', '7/8', '9/8', '11/8', '13/8']);
    const synths = new Map();
    const WAVEFORMS = new Set(['sine', 'square', 'triangle', 'sawtooth']);
    let clickSynth = null;
    let tickEvent = null;
    let playing = false;
    let timeline = [];
    let totalTicks = 0;
    let tick = 0;
    let barIndex = 0;
    let barStartTick = 0;

    const byId = id => document.getElementById(id);

    function parseSignature(value) {
        const text = SIGNATURES.has(value) ? value : '4/4';
        const [numerator, denominator] = text.split('/').map(Number);
        return {
            text, numerator, denominator,
            ticks: numerator * (16 / denominator),
            beats: numerator * (4 / denominator),
            pulseTicks: denominator === 8 ? 2 : 4
        };
    }

    function readTimeline() {
        return [...document.querySelectorAll('#sequencer .bar')].map(bar => {
            const signature = parseSignature(bar.querySelector('.time-signature')?.value);
            const block = bar.querySelector('.block-slot .code-block');
            return {
                ...signature,
                code: block ? (block.dataset.code ?? block.querySelector('pre')?.textContent ?? '') : '',
                waveform: WAVEFORMS.has(bar.dataset.waveform) ? bar.dataset.waveform : 'sine'
            };
        });
    }

    // Tiny expression interpreter: numbers, named variables, + - * /,
    // parentheses and random(min,max). No eval or arbitrary JavaScript.
    function evaluateExpression(expression, variables) {
        const tokens = expression.match(/\s*(?:\d+(?:\.\d+)?|\.\d+|[A-Za-z_$][\w$]*|[()+\-*/,])\s*/g) || [];
        if (tokens.join('').replace(/\s/g, '') !== expression.replace(/\s/g, '')) {
            throw new Error(`Unsupported expression: ${expression}`);
        }
        const t = tokens.map(token => token.trim());
        let at = 0;
        function primary() {
            const value = t[at++];
            if (value === '+' || value === '-') {
                return (value === '-' ? -1 : 1) * primary();
            }
            if (value === '(') {
                const result = addition();
                if (t[at++] !== ')') throw new Error('Missing closing parenthesis.');
                return result;
            }
            if (value === 'random') {
                if (t[at++] !== '(') throw new Error('Expected random(min, max).');
                const low = addition();
                if (t[at++] !== ',') throw new Error('Expected comma in random().');
                const high = addition();
                if (t[at++] !== ')') throw new Error('Expected closing parenthesis in random().');
                if (low > high) throw new Error('random() minimum exceeds maximum.');
                return low + Math.random() * (high - low);
            }
            if (value && /^(?:\d|\.)/.test(value)) return Number(value);
            if (value && Object.prototype.hasOwnProperty.call(variables, value)) return variables[value];
            throw new Error(`Unknown variable or value: ${value || '(empty)'}`);
        }
        function multiplication() {
            let result = primary();
            while (t[at] === '*' || t[at] === '/') {
                const operator = t[at++];
                const rhs = primary();
                result = operator === '*' ? result * rhs : result / rhs;
            }
            return result;
        }
        function addition() {
            let result = multiplication();
            while (t[at] === '+' || t[at] === '-') {
                const operator = t[at++];
                const rhs = multiplication();
                result = operator === '+' ? result + rhs : result - rhs;
            }
            return result;
        }
        const result = addition();
        if (at !== t.length || !Number.isFinite(result)) {
            throw new Error(`Invalid expression: ${expression}`);
        }
        return result;
    }

    function splitArguments(text) {
        let depth = 0;
        let split = -1;
        for (let i = 0; i < text.length; i++) {
            if (text[i] === '(') depth++;
            if (text[i] === ')') depth--;
            if (text[i] === ',' && depth === 0) {
                if (split !== -1) throw new Error('playNote() takes at most two arguments.');
                split = i;
            }
        }
        return split === -1 ? [text.trim()] :
            [text.slice(0, split).trim(), text.slice(split + 1).trim()];
    }

    function compileCode(source, maxBeats, context = {}) {
        const variables = Object.create(null);
        const builtins = {
            numberOfBeatsInBar: context.numerator ?? 4,
            durationOfOneBeat: 4 / (context.denominator ?? 4),
            barDurationInBeats: maxBeats,
            currentBarNumber: context.barNumber ?? 1,
            totalNumberOfBars: context.totalBars ?? 1,
            tempoInBeatsPerMinute: context.bpm ?? 120
        };
        for (const [name, value] of Object.entries(builtins)) {
            Object.defineProperty(variables, name, {
                value, writable: false, enumerable: true, configurable: false
            });
        }
        let text = source.replace(/\/\/[^\n]*/g, '').trim();
        // Support the starter loop, including i in note expressions.
        const loopPattern = /for\s*\(\s*let\s+(\w+)\s*=\s*0\s*;\s*\1\s*<\s*([A-Za-z_$][\w$]*|\d+)\s*;\s*\1\+\+\s*\)\s*\{([^{}]*)\}/g;
        text = text.replace(loopPattern, (_whole, variable, countText, body) => {
            const count = /^\d+$/.test(countText) ? Number(countText) : variables[countText];
            if (!Number.isInteger(count) || count < 0) {
                throw new Error(`Unknown or invalid loop limit: ${countText}`);
            }
            if (count > MAX_NOTES) throw new Error('Maximum 32 loop repetitions.');
            return Array.from({length: count}, (_, i) =>
                body.replace(new RegExp(`\\b${variable}\\b`, 'g'), String(i))
            ).join('\n');
        });
        const notes = [];
        let elapsed = 0;
        // Parse statements in order. Each statement ends in a semicolon.
        for (const raw of text.split(';')) {
            const statement = raw.trim();
            if (!statement) continue;
            const declaration = statement.match(/^(let|const)\s+([A-Za-z_$][\w$]*)\s*=\s*([\s\S]+)$/);
            const assignment = statement.match(/^([A-Za-z_$][\w$]*)\s*=\s*([\s\S]+)$/);
            if (declaration) {
                const [, kind, name, expression] = declaration;
                if (Object.prototype.hasOwnProperty.call(variables, name)) {
                    throw new Error(`Variable ${name} already exists.`);
                }
                variables[name] = evaluateExpression(expression, variables);
                // Mark const bindings to prevent reassignment.
                if (kind === 'const') Object.defineProperty(variables, name, {writable: false});
            } else if (assignment) {
                const [, name, expression] = assignment;
                if (!Object.prototype.hasOwnProperty.call(variables, name)) {
                    throw new Error(`Unknown variable: ${name}`);
                }
                const descriptor = Object.getOwnPropertyDescriptor(variables, name);
                if (!descriptor.writable) throw new Error(`Cannot reassign const ${name}.`);
                variables[name] = evaluateExpression(expression, variables);
            } else {
                const call = statement.match(/^playNote\s*\(([\s\S]*)\)$/);
                if (!call) throw new Error('Supported: let, const, assignment, playNote(), and starter for-loops.');
                const args = splitArguments(call[1]);
                const frequency = evaluateExpression(args[0], variables);
                const duration = args.length === 2 ? evaluateExpression(args[1], variables) : 1;
                if (notes.length >= MAX_NOTES) throw new Error('Maximum 32 notes per block.');
                if (frequency < 20 || frequency > 10000 || duration <= 0) {                    throw new Error('Frequency must be 20-10000 Hz and duration positive.');
                }
                if (elapsed + duration > maxBeats + 0.000001) {
                    throw new Error(`Notes exceed this bar (${maxBeats} quarter-note beats).`);
                }
                notes.push({frequency, startBeat: elapsed, duration});
                elapsed += duration;
            }
        }
        return notes;
    }

    function setStatus(message) {
        const element = byId('playback-status');
        if (element) element.textContent = message;
    }

    function showBar(index) {
        document.querySelectorAll('#sequencer .bar').forEach((bar, i) => {
            bar.classList.toggle('playing-bar', i === index);
        });
    }

    function updateDivisions() {
        const container = byId('transport-divisions');
        if (!container) return;
        const bars = readTimeline();
        container.replaceChildren();
        for (let i = 0; i < bars.length; i++) {
            const bar = bars[i];
            const division = document.createElement('div');
            division.className = 'transport-division';
            division.style.flex = `${bar.ticks} 1 0`;
            division.style.minWidth = '0';
            const label = document.createElement('span');
            label.textContent = String(i + 1);
            division.appendChild(label);
            for (let beat = 0; beat < bar.numerator; beat++) {
                const cell = document.createElement('div');
                cell.className = 'transport-beat';
                division.appendChild(cell);
            }
            container.appendChild(division);
        }
    }

    function updateDisplay(fraction, index, pulse) {
        const percent = Math.max(0, Math.min(100, fraction * 100));
        if (byId('transport-fill')) byId('transport-fill').style.width = `${percent}%`;
        if (byId('transport-marker')) byId('transport-marker').style.left = `${percent}%`;
        if (byId('transport-position')) {
            byId('transport-position').textContent = `Bar ${index + 1} Â· Beat ${pulse + 1}`;
        }
        document.querySelectorAll('.transport-beat').forEach(cell => {
            cell.classList.remove('active-beat', 'active-downbeat');
        });
        if (!playing) return;
        const division = byId('transport-divisions')?.children[index];
        const cell = division?.querySelectorAll('.transport-beat')[pulse];
        if (cell) cell.classList.add(pulse === 0 ? 'active-downbeat' : 'active-beat');
    }

    function stop() {
        if (tickEvent !== null) {
            Tone.Transport.clear(tickEvent);
            tickEvent = null;
        }
        Tone.Transport.stop();
        Tone.Transport.position = 0;
        for (const synth of synths.values()) synth.releaseAll();
        if (clickSynth) clickSynth.triggerRelease();
        playing = false;
        tick = 0;
        barIndex = 0;
        barStartTick = 0;
        showBar(-1);
        updateDisplay(0, 0, 0);
        setStatus('Stopped');
    }

    async function play() {
        if (playing) return;
        try {
            await Tone.start();
            for (const waveform of WAVEFORMS) {
                if (!synths.has(waveform)) {
                    const voice = new Tone.PolySynth(Tone.Synth, {
                        oscillator: { type: waveform }
                    }).toDestination();
                    voice.volume.value = -16;
                    synths.set(waveform, voice);
                }
            }
            if (!clickSynth) {
                clickSynth = new Tone.MembraneSynth({
                    pitchDecay: 0.008, octaves: 1.5,
                    envelope: { attack: 0.001, decay: 0.045, sustain: 0, release: 0.02 }
                }).toDestination();
                clickSynth.volume.value = -18;
            }
            timeline = readTimeline();
            if (!timeline.length) return;
            totalTicks = timeline.reduce((sum, bar) => sum + bar.ticks, 0);
            tick = 0;
            barIndex = 0;
            barStartTick = 0;
            updateDivisions();
            Tone.Transport.stop();
            Tone.Transport.position = 0;
            Tone.Transport.timeSignature = 4; // Internal grid only; per-bar metre is handled below.
            const tempo = Math.max(40, Math.min(200, Number(byId('tempo')?.value) || 120));
            Tone.Transport.bpm.value = tempo;
            playing = true;
            tickEvent = Tone.Transport.scheduleRepeat(time => {
                if (!playing) return;
                const bar = timeline[barIndex];
                const localTick = tick - barStartTick;
                const noteBarStartTick = barStartTick;
                const pulse = Math.floor(localTick / bar.pulseTicks);
                const beatSeconds = 60 / Tone.Transport.bpm.value;

                if (localTick === 0) {
                    try {
                        // Read both the code and waveform from the live bar.
                        // The timeline snapshot still determines bar duration.
                        const currentBarElement = document.querySelectorAll('#sequencer .bar')[barIndex];
                        const currentBlock = currentBarElement?.querySelector('.block-slot .code-block');
                        const currentCode = currentBlock
                            ? (currentBlock.dataset.code ?? currentBlock.querySelector('pre')?.textContent ?? '')
                            : '';
                        const selectedWaveform = currentBarElement?.dataset.waveform;
                        const activeWaveform = WAVEFORMS.has(selectedWaveform) ? selectedWaveform : 'sine';
                        const currentSpeed = Number(currentBarElement?.dataset.speed || 1);
                        const currentPitch = Number(currentBarElement?.dataset.pitchMultiplier || 1);
                        const speed = [0.5, 1, 2].includes(currentSpeed) ? currentSpeed : 1;
                        const pitchMultiplier = [0.5, 1, 2].includes(currentPitch) ? currentPitch : 1;
                        const originalNotes = compileCode(currentCode, bar.beats, {
                            numerator: bar.numerator,
                            denominator: bar.denominator,
                            barNumber: barIndex + 1,
                            totalBars: timeline.length,
                            bpm: Tone.Transport.bpm.value
                        });
                        const repetitions = speed === 2 ? 2 : 1;
                        for (let repeat = 0; repeat < repetitions; repeat++) {
                            for (const note of originalNotes) {
                                const startBeat = (note.startBeat + repeat * bar.beats) / speed;
                                if (startBeat >= bar.beats) continue;
                                // Half Speed is clipped at the current bar boundary.
                                const duration = Math.min(note.duration / speed, bar.beats - startBeat);
                                const frequency = note.frequency * pitchMultiplier;
if (frequency < 20 || frequency > 10000) {                                    Tone.Draw.schedule(() => setStatus(
                                        `Bar ${barIndex + 1}: transformed pitch ${frequency.toFixed(1)} Hz is outside 20-10000 Hz.`
                                    ), time);
                                    continue;
                                }
                                synths.get(activeWaveform).triggerAttackRelease(
                                    frequency,
                                    Math.max(0.01, duration * beatSeconds * 0.9),
                                    time + startBeat * beatSeconds
                                );
                                const visualNote = {
                                    frequency,
                                    duration,
                                    waveform: activeWaveform,
                                    notePositionTicks: noteBarStartTick + startBeat * 4,
                                    totalSequenceTicks: totalTicks,
                                    barIndex,
                                    noteIndex: startBeat
                                };
                                Tone.Draw.schedule(() => {
                                    window.dispatchEvent(new CustomEvent('words-to-sounds-note', {
                                        detail: visualNote
                                    }));
                                }, time + startBeat * beatSeconds);
                            }
                        }
                    } catch (error) {
                        Tone.Draw.schedule(() => setStatus(`Bar ${barIndex + 1}: ${error.message}`), time);
                    }
                }
                if (localTick % bar.pulseTicks === 0 && byId('metronome-toggle')?.checked) {
                    clickSynth.triggerAttackRelease(localTick === 0 ? 'C5' : 'C4', '32n', time);
                }
                const currentIndex = barIndex;
                const fraction = tick / totalTicks;
                Tone.Draw.schedule(() => {
                    showBar(currentIndex);
                    updateDisplay(fraction, currentIndex, pulse);
                }, time);

                tick++;
                if (tick - barStartTick >= bar.ticks) {
                    barStartTick += bar.ticks;
                    barIndex++;
                    if (barIndex >= timeline.length) {
                        tick = 0;
                        barIndex = 0;
                        barStartTick = 0;
                    }
                }
            }, '16n', 0);
            Tone.Transport.start();
            setStatus('Playing');
        } catch (error) {
            stop();
            setStatus(`Audio error: ${error.message}`);
            console.error(error);
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        const playButton = byId('play-sequence');
        const stopButton = byId('stop-sequence');
        const tempoSlider = byId('tempo');
        const tempoValue = byId('tempo-value');
        const sequencer = byId('sequencer');
        if (!playButton || !stopButton || !tempoSlider || !sequencer || typeof Tone === 'undefined') {
            console.error('Words to Sounds: missing playback controls or Tone.js.');
            return;
        }
        playButton.addEventListener('click', play);
        stopButton.addEventListener('click', stop);
        tempoSlider.addEventListener('input', () => {
            const bpm = Math.max(40, Math.min(200, Number(tempoSlider.value) || 120));
            if (tempoValue) tempoValue.textContent = String(bpm);
            if (playing) Tone.Transport.bpm.value = bpm;
        });
        if (tempoValue) tempoValue.textContent = tempoSlider.value;

        // Editing metre or segment count during playback stops the current
        // sequence, avoiding stale bar lengths or transport positions.
        sequencer.addEventListener('change', event => {
            if (event.target.matches('.time-signature')) {
                if (playing) stop();
                updateDivisions();
            }
        });
        byId('segment-count')?.addEventListener('change', () => {
            if (playing) stop();
            // sketch.js creates the new segments in its own change handler.
            updateDivisions();
        });
        updateDivisions();
        updateDisplay(0, 0, 0);
    });
})();
