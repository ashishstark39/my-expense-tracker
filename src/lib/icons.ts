import type { ComponentType } from 'react'
import {
  IconBasket, IconBolt, IconCar, IconCoffee, IconDeviceMobile, IconGift, IconHeart, IconHome, IconMedicalCross,
  IconMotorbike, IconMovie, IconMusic, IconPaw, IconPigMoney, IconPlane, IconSchool, IconShoppingBag, IconTag,
  IconTrendingUp, IconUser,
} from '@tabler/icons-react'

type IconCmp = ComponentType<{ size?: number | string; stroke?: number | string; color?: string }>

export const ICONS: Record<string, IconCmp> = {
  home: IconHome,
  heart: IconHeart,
  motorbike: IconMotorbike,
  'shopping-bag': IconShoppingBag,
  user: IconUser,
  'trending-up': IconTrendingUp,
  'pig-money': IconPigMoney,
  tag: IconTag,
  car: IconCar,
  coffee: IconCoffee,
  gift: IconGift,
  plane: IconPlane,
  'medical-cross': IconMedicalCross,
  school: IconSchool,
  'device-mobile': IconDeviceMobile,
  bolt: IconBolt,
  movie: IconMovie,
  basket: IconBasket,
  paw: IconPaw,
  music: IconMusic,
}

export const iconFor = (name: string): IconCmp => ICONS[name] ?? IconTag
