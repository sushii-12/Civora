import type { CollectionPoint } from '../api/types'
import { formatNumber } from '../lib/data'
import { FillMeter } from './ui'

export function PointCapacity({ point, detailed = false }: { point: CollectionPoint; detailed?: boolean }) {
  const { capacity, current_fill_level: fill } = point
  return <div className="portal-capacity">
    {detailed ? <dl className="capacity-data">
      <div><dt>Maximum capacity</dt><dd>{formatNumber(capacity)} kg</dd></div>
      <div><dt>Estimated fill</dt><dd>{formatNumber(fill)} kg</dd></div>
      <div><dt>Remaining capacity</dt><dd>{formatNumber(Math.max(0, capacity - fill))} kg</dd></div>
    </dl> : <p className="portal-note">{formatNumber(fill)} / {formatNumber(capacity)} kg estimated fill</p>}
    <FillMeter fill={fill} capacity={capacity} />
  </div>
}
