"use client"

import { useState } from "react"
import Button from "@mui/material/Button"
import MenuItem from "@mui/material/MenuItem"
import TextField from "@mui/material/TextField"
import Typography from "@mui/material/Typography"
import { styled } from "@mui/material/styles"
import { SUGGESTION_STATUSES, suggestionStatusLabel } from "@/shared/suggestions"
import { useSession } from "@/client/state/SessionProvider"
import { useSuggestions } from "@/client/state/useSuggestions"
import { BoardGate } from "@/components/board/BoardGate"
import {
  ButtonRow,
  ConfirmDialog,
  ErrorAlert,
  FormStack,
  LoadingState,
  NoticeAlert,
  PageMain,
} from "@/components/layout/PageFrame"

const Card = styled("li")(({ theme }) => ({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: theme.spacing(1),
  padding: theme.spacing(2.5),
  borderRadius: theme.shape.borderRadius,
  backgroundColor: theme.vars.palette.background.paper,
  color: theme.vars.palette.text.primary,
  border: `1px solid ${theme.vars.palette.divider}`,
  overflowWrap: "anywhere",
}))

const CardList = styled("ul")(({ theme }) => ({
  listStyle: "none",
  margin: 0,
  padding: 0,
  display: "flex",
  flexDirection: "column",
  gap: theme.spacing(2),
}))

const day = (iso) => new Date(iso).toLocaleDateString()

const SuggestionList = () => {
  const { user } = useSession()
  const {
    suggestions,
    isLoading,
    errorMessage,
    notice,
    add,
    answer,
    downloadCsv,
    startOver,
  } = useSuggestions()
  const [text, setText] = useState("")
  const [fromName, setFromName] = useState("")
  const [isSaving, setIsSaving] = useState(false)
  const [answering, setAnswering] = useState(null)
  const [status, setStatus] = useState("yes")
  const [note, setNote] = useState("")
  const [isStartingOver, setIsStartingOver] = useState(false)
  const [confirmation, setConfirmation] = useState("")

  const handleAdd = async (event) => {
    event.preventDefault()
    setIsSaving(true)
    const wasAdded = await add({ text, fromName })
    setIsSaving(false)
    if (wasAdded) {
      setText("")
    }
  }

  const openAnswer = (suggestion) => {
    setStatus(suggestion.status === "open" ? "yes" : suggestion.status)
    setNote("")
    setAnswering(suggestion)
  }

  const handleAnswer = async () => {
    setIsSaving(true)
    await answer({ suggestionId: answering.id, status, note })
    setIsSaving(false)
    setAnswering(null)
  }

  const handleStartOver = async () => {
    setIsSaving(true)
    await startOver(confirmation)
    setIsSaving(false)
    setIsStartingOver(false)
  }

  const renderList = () => {
    if (suggestions.length === 0) {
      return <Typography>Nothing on the list yet.</Typography>
    }
    return (
      <CardList>
        {suggestions.map((suggestion) => (
          <Card key={suggestion.id}>
            <Typography>{suggestion.text}</Typography>
            <Typography variant="body2" color="text.secondary">
              {suggestion.fromName}, {day(suggestion.createdAt)}
            </Typography>
            <Typography sx={{ fontWeight: 600 }}>
              {suggestionStatusLabel(suggestion.status)}
            </Typography>
            {suggestion.answers.map((item) => (
              <Typography key={item.at} variant="body2">
                {day(item.at)}, {item.byEmail}:{" "}
                {suggestionStatusLabel(item.status)}
                {item.note ? `. ${item.note}` : ""}
              </Typography>
            ))}
            <Button size="small" onClick={() => openAnswer(suggestion)}>
              {suggestion.answers.length > 0 ? "Change the answer" : "Answer"}
            </Button>
          </Card>
        ))}
      </CardList>
    )
  }

  const renderStartOver = () => {
    if (!user || user.role !== "president") {
      return null
    }
    return (
      <>
        <Typography variant="h5" component="h2">
          Practice houses
        </Typography>
        <Typography>
          Try anything on this site. When it gets messy, start over with 100
          fresh made-up houses.
        </Typography>
        <ButtonRow>
          <Button
            variant="outlined"
            color="warning"
            onClick={() => {
              setConfirmation("")
              setIsStartingOver(true)
            }}
          >
            Start over
          </Button>
        </ButtonRow>
      </>
    )
  }

  if (isLoading) {
    return <LoadingState label="Loading the list" />
  }
  if (!suggestions) {
    return <ErrorAlert message={errorMessage} />
  }

  return (
    <>
      <ErrorAlert message={errorMessage} />
      <NoticeAlert message={notice} />
      <Typography>
        Write down anything that is wrong, missing, or confusing. One idea at a
        time works best. Nothing here is ever deleted.
      </Typography>
      <FormStack onSubmit={handleAdd}>
        <TextField
          label="What should change?"
          value={text}
          onChange={(event) => setText(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 2000 } }}
          multiline
          minRows={3}
          required
        />
        <TextField
          label="Your name"
          value={fromName}
          onChange={(event) => setFromName(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 80 } }}
          autoComplete="name"
          required
        />
        <Button type="submit" variant="contained" disabled={isSaving}>
          Add to the list
        </Button>
      </FormStack>
      {renderList()}
      {suggestions.length > 0 ? (
        <ButtonRow>
          <Button variant="outlined" onClick={downloadCsv}>
            Download the list
          </Button>
        </ButtonRow>
      ) : null}
      {renderStartOver()}
      <ConfirmDialog
        open={Boolean(answering)}
        title="Answer this suggestion"
        body={answering ? answering.text : ""}
        confirmLabel="Save answer"
        isBusy={isSaving}
        onConfirm={handleAnswer}
        onCancel={() => setAnswering(null)}
      >
        <TextField
          select
          label="Decision"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          margin="normal"
          fullWidth
        >
          {SUGGESTION_STATUSES.map((item) => (
            <MenuItem key={item} value={item}>
              {suggestionStatusLabel(item)}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          label="Why, or any details (optional)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 1000 } }}
          margin="normal"
          multiline
          fullWidth
        />
      </ConfirmDialog>
      <ConfirmDialog
        open={isStartingOver}
        title="Start over?"
        body="This erases every house, charge, payment, and homeowner login on this practice site and puts 100 made-up houses back. Suggestions and board logins stay."
        confirmLabel="Start over"
        isBusy={isSaving}
        isBlocked={confirmation !== "START OVER"}
        onConfirm={handleStartOver}
        onCancel={() => setIsStartingOver(false)}
      >
        <TextField
          label="Type START OVER to confirm"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          margin="normal"
          autoComplete="off"
          fullWidth
        />
      </ConfirmDialog>
    </>
  )
}

export const SuggestionsPage = () => {
  return (
    <BoardGate>
      <PageMain>
        <Typography variant="h4" component="h1">
          Suggestions
        </Typography>
        <SuggestionList />
      </PageMain>
    </BoardGate>
  )
}
