import { describe, it, expect } from 'vitest'
import { computeSha256, isWithinDateRange, verifyLedgerIntegrity } from './cryptoAudit'

describe('cryptoAudit utilities', () => {
  it('computes valid 64-char hex SHA-256 string', async () => {
    const hash = await computeSha256('hello nexus audit ledger')
    expect(hash).toHaveLength(64)
    expect(/^[a-f0-9]{64}$/.test(hash)).toBe(true)
  })

  it('determines if timestamps are within date ranges correctly', () => {
    const now = Date.now()
    const fiveMinutesAgo = new Date(now - 5 * 60 * 1000).toISOString()
    const twoDaysAgo = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString()
    const twoMonthsAgo = new Date(now - 60 * 24 * 60 * 60 * 1000).toISOString()

    // 24h
    expect(isWithinDateRange(fiveMinutesAgo, '24h')).toBe(true)
    expect(isWithinDateRange(twoDaysAgo, '24h')).toBe(false)

    // 7d
    expect(isWithinDateRange(twoDaysAgo, '7d')).toBe(true)
    expect(isWithinDateRange(twoMonthsAgo, '7d')).toBe(false)

    // 30d
    expect(isWithinDateRange(twoDaysAgo, '30d')).toBe(true)
    expect(isWithinDateRange(twoMonthsAgo, '30d')).toBe(false)

    // all / custom
    expect(isWithinDateRange(twoMonthsAgo, 'all')).toBe(true)
    expect(isWithinDateRange(twoMonthsAgo, 'custom')).toBe(true)
  })

  it('verifies ledger integrity with empty logs', async () => {
    const report = await verifyLedgerIntegrity([])
    expect(report.isValid).toBe(true)
    expect(report.totalChecked).toBe(0)
    expect(report.status).toBe('EMPTY')
  })

  it('verifies valid ledger items and detects invalid hashes', async () => {
    const validLogs = [
      {
        id: 'AUD-01',
        timestamp: '2026-11-12T08:00:00Z',
        hashFull: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
        payload: { action: 'LOGIN' },
      },
      {
        id: 'AUD-02',
        timestamp: '2026-11-12T08:15:00Z',
        hashFull: '98fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855e3b0c442',
        payload: { orderId: 'ORD-101' },
      },
    ]

    const validReport = await verifyLedgerIntegrity(validLogs)
    expect(validReport.isValid).toBe(true)
    expect(validReport.totalChecked).toBe(2)
    expect(validReport.validCount).toBe(2)
    expect(validReport.invalidCount).toBe(0)
    expect(validReport.status).toBe('VALID')
    expect(validReport.merkleRoot).toHaveLength(64)

    // Corrupted log
    const corruptedLogs = [
      ...validLogs,
      {
        id: 'AUD-03',
        timestamp: '2026-11-12T08:30:00Z',
        hashFull: 'invalid-tampered-hash',
      },
    ]

    const invalidReport = await verifyLedgerIntegrity(corruptedLogs)
    expect(invalidReport.isValid).toBe(false)
    expect(invalidReport.totalChecked).toBe(3)
    expect(invalidReport.validCount).toBe(2)
    expect(invalidReport.invalidCount).toBe(1)
    expect(invalidReport.status).toBe('TAMPERED')
  })

  it('supports hashes with 0x prefix from PostgreSQL/blockchain seeds', async () => {
    const prefixedLogs = [
      {
        id: 'AUD-01',
        timestamp: '2026-11-12T08:00:00Z',
        hashFull: '0x8f4e2b9a1c3d5e7f90123456789abcdef0123456789abcdef0123456789abc01',
        payload: { policy: 'OAUTH2' },
      },
      {
        id: 'AUD-02',
        timestamp: '2026-11-12T08:10:00Z',
        hashFull: '0x7a3b9c8d2e1f4a5b6c7d8e9f0123456789abcdef0123456789abcdef01234502',
        payload: { kyc: true },
      },
    ]

    const report = await verifyLedgerIntegrity(prefixedLogs)
    expect(report.isValid).toBe(true)
    expect(report.totalChecked).toBe(2)
    expect(report.validCount).toBe(2)
    expect(report.invalidCount).toBe(0)
    expect(report.status).toBe('VALID')
    expect(report.merkleRoot).toHaveLength(64)
    expect(report.merkleRoot).not.toBe('0000000000000000000000000000000000000000000000000000000000000000')
  })
})

