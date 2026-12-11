import { useEffect, type AnchorHTMLAttributes } from 'react'
import { itemId, refreshWowheadLinks, wowheadData } from '../wowhead.ts'

type Props = AnchorHTMLAttributes<HTMLAnchorElement> & {
  item: string // simc item string, e.g. ",id=1,bonus_id=2" or ",id=1,ilevel=311"
  name: string
  pieces?: number[] // equipped item ids, for set bonuses
  rename?: boolean // let Wowhead replace the text with the item's real name
}

// A Wowhead link: hover shows the in-game tooltip, and Wowhead adds the icon and quality color.
export const ItemLink = ({ item, name, pieces, rename, ...props }: Props) => {
  useEffect(refreshWowheadLinks)
  return (
    <a
      href={`https://www.wowhead.com/item=${itemId(item)}`}
      data-wowhead={wowheadData(item, pieces)}
      data-wh-rename-link={rename ? 'true' : undefined}
      target="_blank"
      rel="noreferrer"
      className="hover:underline"
      {...props}
    >
      {name}
    </a>
  )
}
