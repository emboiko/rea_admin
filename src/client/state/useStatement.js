"use client"

import { useEffect, useState } from "react"
import { splitPayUrl } from "@/shared/payLink"
import { statementService } from "@/client/services/statementService"

export const useStatement = (initialPayToken) => {
  const [statement, setStatement] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState("")
  const [notice, setNotice] = useState("")

  useEffect(() => {
    const load = async () => {
      setIsLoading(true)
      setErrorMessage("")
      try {
        if (initialPayToken) {
          const opened = await statementService.openSession(initialPayToken)
          setStatement(opened)
          // The pay code is a secret, and once the server has traded it for a cookie, the page takes the code out of the address bar.
          window.history.replaceState({}, "", "/pay")
        } else {
          const current = await statementService.getCurrent()
          setStatement(current)
        }
      } catch (error) {
        // Arriving at /pay with no letter open is normal, and the page asks for the code.
        const isFirstVisit = !initialPayToken && error.statusCode === 401
        if (!isFirstVisit) {
          setErrorMessage(error.message)
        }
      } finally {
        setIsLoading(false)
      }
    }
    load()
  }, [initialPayToken])

  const openCode = async (typedCode) => {
    setErrorMessage("")
    const payToken = splitPayUrl(typedCode).code || typedCode
    try {
      const opened = await statementService.openSession(payToken)
      setStatement(opened)
      window.history.replaceState({}, "", "/pay")
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const pay = async (amount) => {
    setErrorMessage("")
    try {
      return await statementService.startCheckout(amount)
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  const claimAccount = async (body) => {
    setErrorMessage("")
    setNotice("")
    const user = await statementService.claimAccount(body)
    const current = await statementService.getCurrent()
    setStatement(current)
    setNotice("Login saved. You can come back without the letter.")
    return user
  }

  const linkToLogin = async () => {
    setErrorMessage("")
    try {
      await statementService.linkToLogin()
      const current = await statementService.getCurrent()
      setStatement(current)
      setNotice("This house is now on your login, under Your dues.")
    } catch (error) {
      setErrorMessage(error.message)
    }
  }

  return {
    linkToLogin,
    statement,
    isLoading,
    errorMessage,
    notice,
    openCode,
    pay,
    claimAccount,
    setErrorMessage,
  }
}
