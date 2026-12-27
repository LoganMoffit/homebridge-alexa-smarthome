import * as E from 'fp-ts/Either';
import { RequestUnsuccessful } from './errors';
import { validateSetEndpointFeaturesSuccessful } from './set-endpoint-features';

describe('validateSetEndpointFeaturesSuccessful', () => {
  test('should succeed when Alexa returns an empty errors list', () => {
    const actual = validateSetEndpointFeaturesSuccessful({
      data: {
        setEndpointFeatures: {
          featureControlResponses: [
            {
              endpointId: 'endpoint-1',
              featureOperationName: 'setTargetSetpoint',
            },
          ],
          errors: [],
        },
      },
    });

    expect(actual).toStrictEqual(E.right(undefined));
  });

  test('should succeed when errors are omitted from a successful mutation', () => {
    const actual = validateSetEndpointFeaturesSuccessful({
      data: {
        setEndpointFeatures: {
          featureControlResponses: [
            {
              endpointId: 'endpoint-1',
              featureOperationName: 'setThermostatMode',
            },
          ],
        },
      },
    });

    expect(actual).toStrictEqual(E.right(undefined));
  });

  test('should fail when Alexa returns a mutation error', () => {
    const response = {
      data: {
        setEndpointFeatures: {
          featureControlResponses: [],
          errors: [{ endpointId: 'endpoint-1', code: 'BAD_REQUEST' }],
        },
      },
    };

    const actual = validateSetEndpointFeaturesSuccessful(response);

    expect(actual).toStrictEqual(
      E.left(
        new RequestUnsuccessful(
          `Error setting smart home device state. Response: ${JSON.stringify(
            response,
            undefined,
            2,
          )}`,
          'BAD_REQUEST',
        ),
      ),
    );
  });

  test('should fail when the GraphQL response contains top-level errors', () => {
    const response = {
      errors: [
        { message: 'Variable has an invalid value', code: 'GRAPHQL_ERROR' },
      ],
    };

    const actual = validateSetEndpointFeaturesSuccessful(response);

    expect(actual).toStrictEqual(
      E.left(
        new RequestUnsuccessful(
          `Error setting smart home device state. Response: ${JSON.stringify(
            response,
            undefined,
            2,
          )}`,
          'GRAPHQL_ERROR',
        ),
      ),
    );
  });
});
