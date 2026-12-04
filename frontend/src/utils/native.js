import { Capacitor } from '@capacitor/core'

// true only inside the Android app (not in a normal browser)
export const isNative = Capacitor.isNativePlatform()

export const fileSrc = (uri) => Capacitor.convertFileSrc(uri)
