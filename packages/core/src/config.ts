export interface AuditConfig {
  /** Average CPU (%) below which a running server counts as idle. */
  idleCpuPercent: number;
  /** Lookback window (days) for CPU and monitoring checks. */
  metricLookbackDays: number;
  snapshotMaxAgeDays: number;
  apiKeyMaxAgeDays: number;
  /** Month-over-month increase (%) that counts as a spike. */
  costSpikePercent: number;
  /** Minimum absolute increase (KRW) so tiny services don't trigger spikes. */
  costSpikeMinDeltaKrw: number;
}

export const DEFAULT_CONFIG: Readonly<AuditConfig> = Object.freeze({
  idleCpuPercent: 5,
  metricLookbackDays: 7,
  snapshotMaxAgeDays: 90,
  apiKeyMaxAgeDays: 90,
  costSpikePercent: 50,
  costSpikeMinDeltaKrw: 10_000,
});
