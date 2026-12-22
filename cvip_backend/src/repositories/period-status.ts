/** SQL of the state of a project or a mission today, from its dates. */

/** SQL expression of a `PeriodStatus`; the item is still ongoing on its last day, and without an end. */
export const periodStatus = (startOn: string, endOn: string): string =>
  `CASE WHEN ${endOn} < current_date THEN 'ended' WHEN ${startOn} > current_date THEN 'upcoming' ELSE 'ongoing' END`
