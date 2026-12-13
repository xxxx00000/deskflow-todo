import type { DeskflowApi } from './index'

declare global {
  interface Window {
    deskflow: DeskflowApi
  }
}
