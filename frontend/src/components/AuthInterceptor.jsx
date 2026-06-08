import { useEffect } from 'react'
import { useAuth } from '@clerk/clerk-react'
import axios from 'axios'

export function AuthInterceptor({ children }) {
  const { getToken } = useAuth()

  useEffect(() => {
    const interceptor = axios.interceptors.request.use(async (config) => {
      try {
        const token = await getToken()
        if (token) {
          config.headers.Authorization = `Bearer ${token}`
        }
      } catch (err) {
        // Token fetch failed, proceed without it
      }
      return config
    })

    return () => {
      axios.interceptors.request.eject(interceptor)
    }
  }, [getToken])

  return children
}
