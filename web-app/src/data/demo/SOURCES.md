Dataset	Tâche	Y homogénéisé	Dimensions X	Train/Test	Échantillons	Source	Licence / droits
corn_eigenvector_nir	Régression	Protein	80 x 700	60 / 20	Grains/échantillons de maïs, NIR, bloc X1 uniquement	Eigenvector CORN : 
https://www.eigenvector.com/data/Corn/	Pas de licence explicite détectée, usage privé/interne seulement
malaria_anopheles_gambiae_oocyst_nir	Classification binaire	x transformé en présence/absence : 0 si oocystes absents,
1 si présents	333 x 2151	227 / 106	Moustiques Anopheles gambiae, spectres NIR, infection malaria/oocystes	Harvard Dataverse DOI 10.7910/DVN/YD34OX	CC-BY 4.0, attribution requise, redistribution à revoir
ohpl_beer_nir	Régression	original_extract	60 x 576	40 / 20	Échantillons de bière, spectres NIR	OHPL / nanxstats/OHPL, beer.rda	GPL-3.0 indiquée, redistribution/publication à revoir
timeseries_viande_espece_viande_ts	Classification multiclasses	meat_species, classes codées 0, 1, 
2	120 x 448	60 / 60	Échantillons de viande, espèces chicken/pork/turkey, spectres FTIR-ATR	Time Series Classification, Meat : 
https://www.timeseriesclassification.com/aeon-toolkit/Meat.zip	Licence non clarifiée, usage privé/interne avant revue

### Meat species spectral axis

The [Quadram Institute fresh minced meat dataset](https://csr.quadram.ac.uk/example-datasets-for-download/)
supplies the 448 wavenumbers in the first column of `MIRFreshMeats.csv`
(`Wavenumbers`), in ascending order from 1005.3495 to 1867.864 cm⁻¹.
These values replace the previously reconstructed descending headers in
`meat/Xtrain.csv` and `meat/Xtest.csv`. The spectral values, column order,
class labels and original train/test split are unchanged. The source
contains duplicate FTIR-ATR acquisitions of 60 independent samples.

Quadram Institute shares the source data under the Creative Commons
Attribution License. Original study by O. Al-Jowder, E. K. Kemsley and
R. H. Wilson (1997), [Mid-infrared spectroscopy and authenticity problems
in selected meats: a feasibility study](https://doi.org/10.1016/S0308-8146(96)00289-0),
*Food Chemistry*, 59.

### Meat specimen and scan metadata

Each row in `Mtrain.csv` or `Mtest.csv` identifies the corresponding spectrum
in the same partition. The two scans of a specimen share an opaque
`sample_id` and have different `scan_id` values. Each partition contains
30 distinct specimens. No specimen occurs in both partitions.

Matching each standardized spectrum to the standardized Quadram columns
gave 120 distinct matches in the original spectral order. The largest
absolute difference after standardization was below 0.000002. The part
of the source column name before `_Run` identifies the specimen. Column
positions distinguish observations because one pair shares a run suffix.
Both sets of identifiers were shuffled independently to avoid encoding
species or supplier names.
