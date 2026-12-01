import {
  Gamepad2,
  Gift,
  Monitor,
  Smartphone,
} from 'lucide-react'
import type { Category } from '../types/store'

export const categoryItems: {
  name: Category
  icon: typeof Smartphone
}[] = [
  { name: 'Top-up', icon: Smartphone },
  { name: 'Software', icon: Monitor },
  { name: 'Games', icon: Gamepad2 },
  { name: 'Gift cards', icon: Gift },
]
