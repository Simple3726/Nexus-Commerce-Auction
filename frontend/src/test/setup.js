import '@testing-library/jest-dom/vitest'
import { configure } from '@testing-library/react'
import { beforeEach } from 'vitest'

configure({ asyncUtilTimeout: 10000 })

beforeEach(() => {
  if (typeof window !== 'undefined') {
    window.sessionStorage?.clear()
  }
})
