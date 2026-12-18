"use client";

import { Plus, Trash2, X } from "lucide-react";
import { Button, Card, CardEyebrow, Input, Select } from "@/components/ui";

export interface DraftQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  timeLimitSeconds: number;
}

const MAX_OPTIONS = 6;
const MIN_OPTIONS = 2;
const TIME_LIMITS = [10, 20, 30, 60];

export function newQuestion(): DraftQuestion {
  return { prompt: "", options: ["", ""], correctIndex: 0, timeLimitSeconds: 20 };
}

interface QuestionEditorProps {
  number: number;
  question: DraftQuestion;
  onChange: (next: DraftQuestion) => void;
  /** Left out for the only question, which cannot be removed. */
  onRemove?: () => void;
}

/** One question in the quiz builder: the prompt, 2–6 answers and which one is right. */
export function QuestionEditor({ number, question, onChange, onRemove }: QuestionEditorProps) {
  const { options, correctIndex } = question;

  function setOption(index: number, value: string) {
    onChange({ ...question, options: options.map((o, i) => (i === index ? value : o)) });
  }

  function removeOption(index: number) {
    // Keep the "correct" mark on the same answer after the list shifts.
    const nextCorrect =
      correctIndex === index ? 0 : correctIndex > index ? correctIndex - 1 : correctIndex;
    onChange({
      ...question,
      options: options.filter((_, i) => i !== index),
      correctIndex: nextCorrect,
    });
  }

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <CardEyebrow>Question {number}</CardEyebrow>
        {onRemove && (
          <Button variant="ghost" size="sm" onClick={onRemove}>
            <Trash2 size={16} aria-hidden /> Remove
          </Button>
        )}
      </div>

      <Input
        label="Question"
        placeholder="Where were the two disciples walking to?"
        maxLength={280}
        value={question.prompt}
        onChange={(event) => onChange({ ...question, prompt: event.target.value })}
      />

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-small font-semibold text-text">
          Answers (tick the correct one)
        </legend>
        {options.map((option, index) => (
          <div key={index} className="flex items-center gap-3">
            <input
              type="radio"
              name={`correct-${number}`}
              checked={correctIndex === index}
              onChange={() => onChange({ ...question, correctIndex: index })}
              aria-label={`Answer ${index + 1} is correct`}
              className="size-5 shrink-0 accent-action"
            />
            <div className="flex-1">
              <Input
                label={`Answer ${index + 1}`}
                hideLabel
                maxLength={120}
                value={option}
                onChange={(event) => setOption(index, event.target.value)}
              />
            </div>
            {options.length > MIN_OPTIONS && (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove answer ${index + 1}`}
                onClick={() => removeOption(index)}
              >
                <X size={16} aria-hidden />
              </Button>
            )}
          </div>
        ))}
        {options.length < MAX_OPTIONS && (
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onClick={() => onChange({ ...question, options: [...options, ""] })}
          >
            <Plus size={16} aria-hidden /> Add an answer
          </Button>
        )}
      </fieldset>

      <div className="max-w-48">
        <Select
          label="Time to answer"
          value={question.timeLimitSeconds}
          onChange={(event) =>
            onChange({ ...question, timeLimitSeconds: Number(event.target.value) })
          }
        >
          {TIME_LIMITS.map((seconds) => (
            <option key={seconds} value={seconds}>
              {seconds} seconds
            </option>
          ))}
        </Select>
      </div>
    </Card>
  );
}
