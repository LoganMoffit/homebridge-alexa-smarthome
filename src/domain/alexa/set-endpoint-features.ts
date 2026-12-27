import * as E from 'fp-ts/Either';
import { Either } from 'fp-ts/Either';
import { AlexaApiError, RequestUnsuccessful } from './errors';

export interface FeatureControlError {
  endpointId?: string | null;
  code?: string | null;
  message?: string | null;
}

export interface SetEndpointFeaturesGraphQlResponse {
  data?: {
    setEndpointFeatures?: {
      featureControlResponses?: unknown[] | null;
      errors?: Array<FeatureControlError | null> | null;
    } | null;
  } | null;
  errors?: Array<{ message?: string | null; code?: string | null }> | null;
}

const firstErrorCode = (
  response: SetEndpointFeaturesGraphQlResponse,
): string | null | undefined => {
  const mutationError = response.data?.setEndpointFeatures?.errors?.find(
    (error) => error != null,
  );
  if (mutationError?.code) {
    return mutationError.code;
  }
  return response.errors?.[0]?.code;
};

const hasGraphQlErrors = (
  response: SetEndpointFeaturesGraphQlResponse,
): boolean => {
  const mutationErrors = response.data?.setEndpointFeatures?.errors;
  const graphQlErrors = response.errors;
  return (
    (Array.isArray(mutationErrors) && mutationErrors.length > 0) ||
    (Array.isArray(graphQlErrors) && graphQlErrors.length > 0)
  );
};

export const validateSetEndpointFeaturesSuccessful = (
  response: SetEndpointFeaturesGraphQlResponse,
): Either<AlexaApiError, void> => {
  if (hasGraphQlErrors(response)) {
    return E.left(
      new RequestUnsuccessful(
        `Error setting smart home device state. Response: ${JSON.stringify(
          response,
          undefined,
          2,
        )}`,
        firstErrorCode(response) ?? null,
      ),
    );
  }
  return E.right(undefined);
};
