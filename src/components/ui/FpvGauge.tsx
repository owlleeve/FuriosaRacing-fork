interface FpvGaugeProps {
  visible: boolean;
  speedMph: number;
  gear: 'D' | 'R' | 'N';
  rpm: number;
}

/**
 * First Person View cockpit HUD gauge (Speed MPH, Gear D/R/N, RPM)
 * reconstructed from car.cpp::drawHUDGauge.
 */
export function FpvGauge({ visible, speedMph, gear, rpm }: FpvGaugeProps) {
  if (!visible) return null;

  const formattedSpeed = String(speedMph).padStart(3, '0');
  const formattedRpm = String(rpm).padStart(3, '0');

  return (
    <div className="fpv-gauge-cluster" aria-label="First Person Cockpit Gauge">
      <div className="fpv-dial fpv-dial-side">
        <span className="fpv-dial-label">GEAR</span>
        <span className="fpv-dial-value">{gear}</span>
      </div>

      <div className="fpv-dial fpv-dial-main">
        <span className="fpv-dial-label">SPEED</span>
        <span className="fpv-dial-speed">{formattedSpeed}</span>
        <span className="fpv-dial-unit">MPH</span>
      </div>

      <div className="fpv-dial fpv-dial-side">
        <span className="fpv-dial-label">RPM</span>
        <span className="fpv-dial-value">{formattedRpm}</span>
      </div>
    </div>
  );
}
