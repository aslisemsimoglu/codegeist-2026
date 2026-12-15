import React, { useState } from 'react';
import {
  Button,
  DatePicker,
  ErrorMessage,
  Form,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitle,
  RequiredAsterisk,
  Select,
  Stack,
  TextArea,
  Textfield,
  useForm,
  LoadingButton,
  SectionMessage,
  Text,
} from '@forge/react';

// Comparison options. `value` is what the backend expects.
const OPERATOR_OPTIONS = [
  { label: 'on or before', value: '<=' },
  { label: 'on or after', value: '>=' },
  { label: 'exactly on', value: '==' },
  { label: 'not on', value: '!=' },
];

// Jira issue keys look like KAN-1.
const ISSUE_KEY_PATTERN = /^\s*[A-Za-z][A-Za-z0-9_]*-[0-9]+\s*$/;

// Rejects empty text and text made only of spaces.
const isFilled = (value) => Boolean(value && value.trim());

// Turns the form values into the payload of the `createDecision` resolver.
const toPayload = (values) => ({
  title: values.title.trim(),
  description: (values.description || '').trim(),
  dependsOn: (values.dependsOn || []).map((option) => option.value),
  assumptions: [
    {
      description: values.assumption.trim(),
      source: {
        product: 'jira',
        issueKey: values.issueKey.trim().toUpperCase(),
        field: 'duedate',
      },
      operator: values.operator.value,
      expectedValue: values.expectedDate,
    },
  ],
});

export const CreateDecisionForm = ({ decisions, onCreate, onClose }) => {
  const { handleSubmit, register, getFieldId, formState } = useForm({
    defaultValues: {
      title: '',
      description: '',
      assumption: '',
      issueKey: '',
      operator: OPERATOR_OPTIONS[0],
      expectedDate: '',
      dependsOn: [],
    },
  });
    const { errors, isSubmitting } = formState;
  const [submitError, setSubmitError] = useState(null);

  // Runs only when every field is valid.
  const submit = async (values) => {
    setSubmitError(null);
    try {
      await onCreate(toPayload(values));
    } catch (e) {
      setSubmitError(e.message);
    }
  };

  // Existing decisions the new one can depend on.
  const dependencyOptions = decisions.map((d) => ({
    label: d.title,
    value: d.id,
  }));

  return (
    <Modal onClose={onClose}>
      <Form onSubmit={handleSubmit(submit)}>
        <ModalHeader>
          <ModalTitle>Create decision</ModalTitle>
        </ModalHeader>

        <ModalBody>
          <Stack space="space.200">
                        {submitError && (
              <SectionMessage appearance="error" title="Decision not created">
                <Text>{submitError}</Text>
              </SectionMessage>
            )}
            <Stack>
              <Label labelFor={getFieldId('title')}>
                Decision
                <RequiredAsterisk />
              </Label>
              <Textfield
                {...register('title', { validate: isFilled, maxLength: 200 })}
                placeholder="Launch beta on Jan 10"
              />
              {errors.title && (
                <ErrorMessage>Enter a title (max 200 characters).</ErrorMessage>
              )}
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('description')}>Description</Label>
              <TextArea {...register('description', { maxLength: 2000 })} />
              {errors.description && (
                <ErrorMessage>Use at most 2000 characters.</ErrorMessage>
              )}
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('assumption')}>
                Assumption
                <RequiredAsterisk />
              </Label>
              <Textfield
                {...register('assumption', {
                  validate: isFilled,
                  maxLength: 500,
                })}
                placeholder="Backend milestone is done by Jan 5"
              />
              {errors.assumption && (
                <ErrorMessage>
                  Enter an assumption (max 500 characters).
                </ErrorMessage>
              )}
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('issueKey')}>
                Jira issue key
                <RequiredAsterisk />
              </Label>
              <Textfield
                {...register('issueKey', {
                  required: true,
                  pattern: ISSUE_KEY_PATTERN,
                })}
                placeholder="KAN-1"
              />
              {errors.issueKey && (
                <ErrorMessage>Enter an issue key such as KAN-1.</ErrorMessage>
              )}
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('operator')}>
                Issue due date must be
                <RequiredAsterisk />
              </Label>
              <Select
                {...register('operator', { required: true })}
                options={OPERATOR_OPTIONS}
              />
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('expectedDate')}>
                Expected date
                <RequiredAsterisk />
              </Label>
              <DatePicker {...register('expectedDate', { required: true })} />
              {errors.expectedDate && (
                <ErrorMessage>Select a date.</ErrorMessage>
              )}
            </Stack>

            <Stack>
              <Label labelFor={getFieldId('dependsOn')}>Depends on</Label>
              <Select
                {...register('dependsOn')}
                options={dependencyOptions}
                isMulti
                placeholder="Select decisions"
              />
            </Stack>
          </Stack>
        </ModalBody>

        <ModalFooter>
          <Button appearance="subtle" onClick={onClose}>
            Cancel
          </Button>
          <LoadingButton
            appearance="primary"
            type="submit"
            isLoading={isSubmitting}
          >
            Create
          </LoadingButton>
        </ModalFooter>
      </Form>
    </Modal>
  );
};