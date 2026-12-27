/* Offline FB sources and single-scan reference models. No I/O, network or timers. */
(function (root) {
  'use strict';

  const timerSource = `FUNCTION_BLOCK "MA_Timer"
{ S7_Optimized_Access := 'TRUE' }
VERSION : 1.0
   VAR_INPUT
      Permit : Bool;
      Reset : Bool;
      Signal : Bool;
      Mode : Int;         // 0 = TON, 1 = TOF, 2 = TP, 3 = repeating clock
      Preset : Time;      // Positive. The IEC timer samples PT on its start edge.
   END_VAR
   VAR_OUTPUT
      Done : Bool;        // Selected IEC Q
      Elapsed : Time;     // Selected IEC ET
      Fault : Bool;
   END_VAR
   VAR
      DelayOn : IEC_TIMER;
      DelayOff : IEC_TIMER;
      PulseClock : IEC_TIMER;
      PreviousMode : Int;
      OffArmed : Bool;
   END_VAR

BEGIN
   // Offline example. Call unconditionally, even when Permit is FALSE.
   #Fault := (#Mode < 0) OR (#Mode > 3) OR (#Preset <= T#0ms);
   #Done := FALSE;
   #Elapsed := T#0ms;

   // Merely setting IN to FALSE starts a TOF and cannot abort a TP.
   IF #Reset OR NOT #Permit OR #Fault OR (#Mode <> #PreviousMode) THEN
      RESET_TIMER(TIMER := #DelayOn);
      RESET_TIMER(TIMER := #DelayOff);
      RESET_TIMER(TIMER := #PulseClock);
      #OffArmed := FALSE;
   END_IF;
   #PreviousMode := #Mode;

   IF #Permit AND NOT #Reset AND NOT #Fault THEN
      CASE #Mode OF
         0:
            #DelayOn.TON(IN := #Signal, PT := #Preset, Q => #Done, ET => #Elapsed);
         1:
            // Require a valid high input since reset before any off delay.
            IF #Signal THEN
               #OffArmed := TRUE;
            END_IF;
            IF #OffArmed THEN
               #DelayOff.TOF(IN := #Signal, PT := #Preset, Q => #Done, ET => #Elapsed);
            END_IF;
         2:
            #PulseClock.TP(IN := #Signal, PT := #Preset, Q => #Done, ET => #Elapsed);
         3:
            // Restart at expiration so the next interval includes no reset scan.
            #DelayOn.TON(IN := #Signal, PT := #Preset, Q => #Done, ET => #Elapsed);
            IF #Done THEN
               RESET_TIMER(TIMER := #DelayOn);
               #DelayOn.TON(IN := TRUE, PT := #Preset);
               #Elapsed := T#0ms;
            END_IF;
      END_CASE;
   END_IF;
END_FUNCTION_BLOCK
`;

  const pidSource = `FUNCTION_BLOCK "MA_PID"
{ S7_Optimized_Access := 'TRUE' }
VERSION : 1.0
   VAR_INPUT
      Permit : Bool;
      Reset : Bool;
      AutoMode : Bool;
      Invert : Bool;      // FALSE: SP - PV. TRUE: PV - SP.
      Setpoint : Real;
      ProcessValue : Real;
      ManualValue : Real;
      Kp : Real;
      Ki : Real;          // Parallel form, per second
      Kd : Real;          // Parallel form, seconds
      SampleMs : DInt;    // Constant call interval, 1..60000 ms in this model
      OutMin : Real;
      OutMax : Real;
   END_VAR
   VAR_OUTPUT
      OutputValue : Real;
      Fault : Bool;
   END_VAR
   VAR
      Integral : LReal;
      PreviousPV : LReal;
      PreviousOut : Real;
      Active : Bool;
      WasAuto : Bool;
      WasInverted : Bool;
   END_VAR
   VAR_TEMP
      Values : Array[0..7] of Real;
      Idx : Int;
      Magnitude : DWord;
      ExpoBits : DWord;
      IntervalSec : LReal;
      Direction : LReal;
      PV : LReal;
      Deviation : LReal;
      PropTerm : LReal;
      DerivTerm : LReal;
      DeltaI : LReal;
      RawValue : LReal;
      LowerBound : LReal;
      UpperBound : LReal;
   END_VAR

BEGIN
   // Offline example only. Call this instance once per cyclic interrupt,
   // including when disabled. SampleMs does not schedule or measure an OB.
   // Use non-retentive state. Revoke Permit on bad process quality.
   #Fault := (#SampleMs <= 0) OR (#SampleMs > DINT#60000);

   // Test the raw REAL exponent before doing any floating-point arithmetic.
   // Reject infinity, NaN and nonzero subnormal inputs, allow signed zero.
   #Values[0] := #Setpoint;
   #Values[1] := #ProcessValue;
   #Values[2] := #ManualValue;
   #Values[3] := #Kp;
   #Values[4] := #Ki;
   #Values[5] := #Kd;
   #Values[6] := #OutMin;
   #Values[7] := #OutMax;
   FOR #Idx := 0 TO 7 DO
      #Magnitude := REAL_TO_DWORD(#Values[#Idx]) AND DW#16#7FFFFFFF;
      #ExpoBits := #Magnitude AND DW#16#7F800000;
      IF (#ExpoBits = DW#16#7F800000) OR
         ((#ExpoBits = DW#16#0) AND (#Magnitude <> DW#16#0)) THEN
         #Fault := TRUE;
      END_IF;
   END_FOR;
   IF NOT #Fault THEN
      #Fault := (#OutMin >= #OutMax) OR (#Kp < 0.0) OR (#Ki < 0.0) OR (#Kd < 0.0)
                OR ((#Kp = 0.0) AND (#Ki = 0.0) AND (#Kd = 0.0));
   END_IF;

   IF #Reset OR NOT #Permit OR #Fault THEN
      // Override even a positive lower limit.
      #OutputValue := 0.0;
      #Integral := 0.0;
      #PreviousPV := 0.0;
      #PreviousOut := 0.0;
      #Active := FALSE;
      #WasAuto := FALSE;
      #WasInverted := FALSE;
   ELSE
      #IntervalSec := DINT_TO_LREAL(#SampleMs) / LREAL#1000.0;
      #LowerBound := REAL_TO_LREAL(#OutMin);
      #UpperBound := REAL_TO_LREAL(#OutMax);
      #PV := REAL_TO_LREAL(#ProcessValue);
      #Direction := LREAL#1.0;
      IF #Invert THEN
         #Direction := -1.0;
      END_IF;
      #Deviation := #Direction * (REAL_TO_LREAL(#Setpoint) - #PV);
      #PropTerm := REAL_TO_LREAL(#Kp) * #Deviation;

      IF NOT #AutoMode THEN
         // For smooth entry to manual, first copy the actual output to ManualValue.
         #OutputValue := LIMIT(MN := #OutMin, IN := #ManualValue, MX := #OutMax);
         #Integral := REAL_TO_LREAL(#OutputValue) - #PropTerm;
      ELSIF #Active AND ((NOT #WasAuto) OR (#WasInverted <> #Invert)) THEN
         // Track the last actual value on entry to auto or a direction change.
         #OutputValue := LIMIT(MN := #OutMin, IN := #PreviousOut, MX := #OutMax);
         #Integral := REAL_TO_LREAL(#OutputValue) - #PropTerm;
      ELSE
         #DerivTerm := 0.0;
         #DeltaI := 0.0;
         IF #Active THEN
            // Differentiate measurement only, with the same action as P and I.
            #DerivTerm := #Direction * REAL_TO_LREAL(#Kd) * (#PreviousPV - #PV) / #IntervalSec;
            #DeltaI := REAL_TO_LREAL(#Ki) * #Deviation * #IntervalSec;
         ELSE
            // The first cold sample has no preceding observation interval.
            #Integral := 0.0;
         END_IF;

         #RawValue := #PropTerm + #DerivTerm + #Integral;
         // Integrate inward freely. Trim the outward step to remaining headroom.
         IF #DeltaI > 0.0 THEN
            #DeltaI := LIMIT(MN := LREAL#0.0, IN := #UpperBound - #RawValue, MX := #DeltaI);
         ELSIF #DeltaI < 0.0 THEN
            #DeltaI := LIMIT(MN := #DeltaI, IN := #LowerBound - #RawValue, MX := LREAL#0.0);
         END_IF;
         #Integral := #Integral + #DeltaI;
         #RawValue := #RawValue + #DeltaI;
         #OutputValue := LREAL_TO_REAL(LIMIT(MN := #LowerBound, IN := #RawValue, MX := #UpperBound));
      END_IF;

      #PreviousPV := #PV;
      #PreviousOut := #OutputValue;
      #WasAuto := #AutoMode;
      #WasInverted := #Invert;
      #Active := TRUE;
   END_IF;
END_FUNCTION_BLOCK
`;

  const crlf = text => text.replace(/\r?\n/g, '\r\n');
  function sources() {
    return {'MA_Timer.scl': crlf(timerSource), 'MA_PID.scl': crlf(pidSource)};
  }

  const isHigh = value => value === true || value === 1;
  const positiveDInt = value => Number.isInteger(value) && value > 0 && value <= 2147483647;
  const clamp = (min, x, max) => Math.max(min, Math.min(max, x));
  const real = x => typeof x === 'number' ? Math.fround(x) : NaN;
  const normalReal = x => Number.isFinite(x) && (x === 0 || Math.abs(x) >= 2 ** -126);
  const realNames = ['Setpoint','ProcessValue','ManualValue','Kp','Ki','Kd','OutMin','OutMax'];

  function simulatePID(prev = {}, input = {}) {
    const args = realNames.map(k => real(input[k] === undefined ? 0 : input[k]));
    const [sp, pv, manual, kp, ki, kd, lo, hi] = args;
    const Fault = !positiveDInt(input.SampleMs) || input.SampleMs > 60000 || !args.every(normalReal) ||
      lo >= hi || kp < 0 || ki < 0 || kd < 0 || (kp === 0 && ki === 0 && kd === 0);
    const clear = {OutputValue: 0, Fault, Integral: 0, PreviousPV: 0, PreviousOut: 0,
      Active: false, WasAuto: false, WasInverted: false};
    if (!isHigh(input.Permit) || isHigh(input.Reset) || Fault) return clear;

    const auto = isHigh(input.AutoMode), inverted = isHigh(input.Invert);
    const dt = input.SampleMs / 1000, sign = inverted ? -1 : 1;
    const error = sign * (sp - pv), p = kp * error;
    const active = prev.Active === true;
    let integral = active ? prev.Integral : 0;
    let out;
    if (!auto || (active && (!prev.WasAuto || prev.WasInverted !== inverted))) {
      out = clamp(lo, auto ? prev.PreviousOut : manual, hi);
      integral = out - p;
    } else {
      const d = active ? sign * kd * (prev.PreviousPV - pv) / dt : 0;
      const raw = p + d + integral;
      let step = active ? ki * error * dt : 0;
      if (step > 0) step = clamp(0, hi - raw, step);
      else if (step < 0) step = clamp(step, lo - raw, 0);
      integral += step;
      out = real(clamp(lo, raw + step, hi));
    }
    return {OutputValue: out, Fault, Integral: integral, PreviousPV: pv, PreviousOut: out,
      Active: true, WasAuto: auto, WasInverted: inverted};
  }

  // dtMs is the time since the preceding scan. A detected edge starts at ET=0.
  function simulateTimer(prev = {}, input = {}, dtMs = 0) {
    const mode = input.Mode === undefined ? 0 : input.Mode;
    const pt = input.Preset, signal = isHigh(input.Signal);
    const Fault = ![0, 1, 2, 3].includes(mode) || !positiveDInt(pt) ||
      !Number.isSafeInteger(dtMs) || dtMs < 0;
    const empty = {Done: false, Elapsed: 0, Fault, PreviousMode: mode,
      LastSignal: false, LatchedPT: 0, OffArmed: false};
    if (Fault || !isHigh(input.Permit) || isHigh(input.Reset)) return empty;
    const old = prev.PreviousMode === mode && !prev.Fault ? prev : empty;
    const state = {...empty, LastSignal: signal};
    const nextTime = () => Math.min(old.LatchedPT, old.Elapsed + dtMs);
    if (mode === 0 || mode === 3) {
      if (!signal) return state;
      state.LatchedPT = old.LastSignal ? old.LatchedPT : pt;
      state.Elapsed = old.LastSignal ? nextTime() : 0;
      state.Done = state.Elapsed >= state.LatchedPT;
      if (mode === 3 && state.Done) { state.Elapsed = 0; state.LatchedPT = pt; }
    } else if (mode === 1) {
      state.OffArmed = signal || old.OffArmed;
      if (!state.OffArmed) return state;
      if (signal) state.Done = true;
      else {
        state.LatchedPT = old.LastSignal ? pt : old.LatchedPT;
        state.Elapsed = old.LastSignal ? 0 : nextTime();
        state.Done = state.Elapsed < state.LatchedPT;
      }
    } else {
      const elapsed = old.Done ? nextTime() : old.Elapsed;
      if (old.Done && elapsed < old.LatchedPT) {
        state.LatchedPT = old.LatchedPT;
        state.Elapsed = elapsed;
        state.Done = true;
      } else if (signal && !old.LastSignal) {
        state.LatchedPT = pt;
        state.Done = true;
      } else if (signal) {
        state.LatchedPT = old.LatchedPT;
        state.Elapsed = old.LatchedPT;
      }
    }
    return state;
  }

  root.MineHelpers = {sources, simulatePID, simulateTimer};
})(typeof window === 'object' ? window : globalThis);
