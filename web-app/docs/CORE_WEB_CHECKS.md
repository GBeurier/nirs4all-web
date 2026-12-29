# Web fits and replay with Core 1.11

## What changed in the numbers

Use rows 0 through 23, with X[i] = [i, i % 3, sin(i)] and y[i] = i² % 17. Train on the first 20 rows, keep the last four for testing, and request three folds with seed 7. These measurements compare the previous Web adapter with the staged Core package. The default validation assignments depend on the engine.

| Fit | Previous validation | Core validation | First prediction on test in both |
| --- | ---: | ---: | ---: |
| Kernel PLS, one component | RMSE 5.04562709 | RMSE 6.36434417 | 5.56582684 |
| AOM PLS, max_components 1, internal cv 2 | RMSE 6.19182928 | RMSE 6.77868466 | 9.02701787 |
| Ridge, alpha 0.1, unequal scans as below | RMSE 0.18385752 | RMSE 0.41858441 | 9.90033482 |
| ml.js k-NN, k 3, labels i % 2 | macro F1 0.10000000000000002 | macro F1 0.1 | class 1 |

| Fit | Previous MAE | Core MAE | Previous R² | Core R² |
| --- | ---: | ---: | ---: | ---: |
| Kernel PLS | 4.07188741 | 5.58145544 | 0.22258637 | −0.23688455 |
| AOM PLS | 5.45677240 | 6.07811718 | −0.17073822 | −0.40317782 |
| Ridge | 0.15489010 | 0.31670842 | 0.99631510 | 0.98090021 |

For Ridge, set both the target and sample ID to floor(i / 2), then give row 0 a distinct ID. Core fits and ranks on scans when the estimator cannot take weights. The displayed RMSE covers 11 training samples and two test samples. The run warns about this choice. For k-NN, accuracy stayed 0.1 and Core also reported balanced accuracy 0.1.

The earlier 12-row Ridge check used X[i] = [i, i % 3] and y[i] = i² % 17. Fold one changed from {0, 5, 8, 11} to {2, 5, 7, 10}. The best alpha changed from 100 to 0.1. Providing the same fold IDs removed the ranking difference.

PLS Canonical on Corn protein with no preprocessing and one component exposed a scaling difference. The first test prediction was 8.19065991 with the coefficient API and 3.35235729 with the Methods manifest defaults for scaling. The largest absolute test difference was 21.62678234. With scale_x and scale_y both false, the new recipe matched all 20 test values exactly. Web now uses these editor defaults. PLS-SVD matched exactly with both scaling options enabled, including the first score of −10.81775842. Both nodes start at one component because the manifest default of two exceeds a single target's width.

The seeded row draw now belongs to Methods. Selecting three of ten positions at seed 0 changed [1, 2, 4] to [4, 7, 9]. At seed 11, [1, 4, 7] became [2, 5, 8]. This can change the rows, references and summaries of explanations. The explanation records the source positions. With all rows included, the linear test checks exact SHAP against b[j] times the difference from the background mean.

## Checks on identity, scoring and transport

- For class 2, two scan probabilities 0.4050125 and 0.41143357 give 0.40822304 for the sample. The UI takes the joined probability columns from Core and aligns them with the class names. Tests compare against the two predictions on replay.
- For a copy check, use all 24 rows above for training, Ridge alpha 1 and row 23 as a copy of row 0 with y[23] = 0. Changing X[23] from [10, 2, 1] to [100, 2, 1] kept the first prediction at 13.01737877 in the fold holding out the parent. A fold training on the parent changed from 6.63409652 to 6.55926160. Only 23 observations were scored. Core needs both origin_ids and copy_of on the record. Web resolves IO's declared names to observation handles.
- For Kennard–Stone at 25% on 24 rows with no CV, a plain splitter recipe trains the final model on all 24. Web gets the partition from Core's fold chart and passes the six validation rows as val. Only 18 rows enter the saved fit. The six scores describe selection validation.
- The worker previously omitted rtResult on Core runs. This blocked the converted predictions evidence file and its display check. The download, comparison and sharing screens already read the run or the exported model. The worker now projects Core's queried scores, source positions, fold IDs, class probabilities and producer into the same result envelope.
- The Web payload and session use version 4. Earlier payloads are refused. Two old archives remain only as negative inputs for the refusal smoke test. Run node tests/fixtures/make-core-model.mjs from web-app to regenerate the current external model and its hand-derived answers. The independent spectra have opposite signs after SNV, so one PLS component predicts 7 or 3.
- For a two-target regression with y[i] = [i + 2, i % 3], the class vocabulary is [[], []]. Reading the fitted prediction kind preserves both numeric outputs, their order, and the second output selector in Explain.

## File and search checks after the browser review

The following checks use the 24 rows above and Ridge with alpha 0.1 unless stated otherwise. The file examples use only the first 20 rows, add 0.1 to the target, and request three folds.

| Example | Previous result | Corrected result |
| --- | --- | --- |
| Xcal, Ycal and folds.csv with columns 0–9 and 10–19 | Three generated folds, RMSE 9.11069428 | Two supplied folds, RMSE 16.87201149 |
| Mcal with sample_id = floor(i / 2), and y = sample_id² % 17 + 0.1 | Twenty independent rows, RMSE 5.37668393 | Ten samples, RMSE 6.62819255. Clearing the column restores the row scores. |
| Zip a branch Ridge alpha [0.1, 10] with final PLS components [1, 2] using the editor defaults | Four settings, RMSE 6.80309429 | Two settings, RMSE 6.84223906 |
| Stack Ridge and two-component PLS, vary final Ridge alpha over [0.1, 10, 1000] | Nine entries, three marked selected, including branch RMSE 9.11069428 and 9.13158968 | Three entries, one winner at alpha 10, RMSE 6.90707137 |
| Concatenate SNV and first derivative, then choose plain or SNV and vary final Ridge as above | Displayed winner retrained at RMSE 7.27674197 | Retraining reproduces 7.13705275 |
| Choose plain or SNV and tune Ridge alpha from 0.1 to 10 for three trials | Both entries showed 0.1 | The winning entry has alpha 8.844777001315062. The other entry identifies alpha as chosen in each fold. Core supplied no individual values for it. |
| Supplied folds 8 and 3, with 4 and 16 validation rows | Labels 1 and 2 | Labels 8 and 3 in preview and results |

With the same files, adding `repetition_id` (0 and 1 for the two scans) keeps the ten samples. Python and Web report RMSECV 6.62819255 with three group folds and mean predictions by `sample_id`. The unaggregated score for those folds is 6.79081256. Adding `group_id` to the supplied-fold example keeps both folds and RMSECV 16.87201149. Both hosts report IO's warning about the reserved column.

For the 24 rows, concatenate SNV and first derivative before the tuned alternatives. The three folds of the winner choose alphas 8.84477700, 0.36169434 and 4.37212717. Python and Web refit at 4.37212717 and give test RMSE 5.66865512. Replaying the first fold's alpha gives 5.56438046. Without a splitter, a sweep containing only 10 gives two validation folds and test RMSE 5.06399715.

A split step on a dataset with its own test rows chooses among all its rows, as the panel of the step says, and the run warns with the number of test rows that it replaces. Corn has 60 training and 20 test rows: Kennard–Stone at 25% gives 60 and 20 rows of the 80.

On the replicate smoke input, the positional profile has 39 validation and 10 test observations with no physical count. Passing the IO record directly gave identical RMSE values of 4.88770548 and 2.25052747. Declaring Sample_ID gives 13 and 5 physical samples and RMSE values of 3.68461613 and 1.64747826.

## Remaining owner requests

These are proposed calls. Web chooses the necessary adapter before fitting. A Core refusal ends the operation.

| Owner | Missing operation | Example and current route |
| --- | --- | --- |
| Core | `run(recipe, dataset, {refit_only: true})` for one fixed recipe | A single Ridge step without CV must fit once. Both DSL and native steps create two validation folds by default. Web keeps DAG-ML fit, replay and export for this case. |
| Core and IO | `dataset(record)` with origin_ids, copy_of and an independent target for a training copy | A copy of s20 with its own measurement must stay in the family and out of the scores. Core requires matching targets. The Web adapter supports different references. |
| Core | `explain(model, X, {method: 'gradient', background_indices})` and `{method: 'latent_directions', components: [1]}` | Show local slopes and the first PLS X weights and loadings. Methods supplies them. A regressor applied to class indicators separately stays on the adapter by maintainer choice. |
| Core | `explain(model, X, {method: 'coefficients', space: 'model_input', standardized: true})` and a separate raw profile | With affine preprocessing the screen needs raw, model and standardized coefficients together. Core chooses one space. Methods supplies the remaining profiles, comparisons, perturbed baselines and signed-mean errors. |
| Core | `explain(model, X, {progress, signal})` with an evaluation count | A ten-row permutation run reports start and completion with a marked estimate. Core has no batch callback. Worker termination still cancels work. Methods sessions report batch progress. |
| Core | `transform(transformerFit, X, step)` on a transformer-only recipe, with separate input axis coordinates | Fit MSC on 20 training rows and display all 24. Core returns 20 in blocks and asks for a model on transform. Methods handles that case and axis-dependent steps. Core supplies the all-row preview for steps without an axis requirement. |
| Core | `chart('pca', {dataset, components: 2})` with coordinates, loadings and explained fractions | The raw Dataset view and transformed Playground view need separate centred projections. Methods preflightPca supplies the scores, loadings, eigenvalues and full trace. |

## Staging

Core runs recipes and reads workflows. DAG-ML and DAG-ML Data remain Core dependencies and serve the special fits. Methods runs the native operators and multimodal pipelines. IO and Formats read files and instrument formats. Datasets supplies public data and hashes. The multimodal CNN imports Lab Burn. The shared UI provides the screens and chart components. No staged component was unused.
