import type { Arrayable, OptionalSchemaOrgPrefix, ResolvableDate, Thing } from '../../types'
import { defineSchemaOrgResolver } from '../../core'
import { resolvableDateToDate } from '../../utils'

type DayOfWeek = OptionalSchemaOrgPrefix<'Friday'
  | 'Monday'
  | 'PublicHolidays'
  | 'Saturday'
  | 'Sunday'
  | 'Thursday'
  | 'Tuesday'
  | 'Wednesday'>

type Time = `${number}${number}:${number}${number}` | `${number}${number}:${number}${number}:${number}${number}`

export interface OpeningHoursSimple extends Thing {
  '@type'?: 'OpeningHoursSpecification'
  /**
   * The day of the week for which these opening hours are valid.
   */
  'dayOfWeek'?: Arrayable<DayOfWeek>
  /**
   * The opening hour of the place or service on the given day(s) of the week.
   * Use '00:00' with closes '23:59' for open all day, or '00:00' with closes '00:00' for closed all day.
   */
  'opens': Time
  /**
   * The closing hour of the place or service on the given day(s) of the week.
   */
  'closes': Time
  /**
   * The date when the item becomes valid.
   */
  'validFrom'?: ResolvableDate
  /**
   * The date after when the item is not valid. For example, the end of an offer, salary period, or a period of opening hours.
   */
  'validThrough'?: ResolvableDate
}

export interface OpeningHoursSpecification extends OpeningHoursSimple {}

export const openingHoursResolver = defineSchemaOrgResolver<OpeningHoursSpecification>({
  defaults: {
    '@type': 'OpeningHoursSpecification',
  },
  resolve(node, ctx) {
    // Google reads seasonal hours as calendar dates (YYYY-MM-DD).
    if (node.validFrom)
      node.validFrom = resolvableDateToDate(node.validFrom, ctx.resolveTemplateParams)
    if (node.validThrough)
      node.validThrough = resolvableDateToDate(node.validThrough, ctx.resolveTemplateParams)
    return node
  },
})
