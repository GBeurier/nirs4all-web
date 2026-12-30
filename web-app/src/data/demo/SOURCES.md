# Web sample data

The demo tables include separate training and test files. The application
licenses cover the software. Each dataset retains its own terms.

## Corn protein

[Eigenvector Research, Corn](https://www.eigenvector.com/data/Corn/).
The demo uses one NIR block (X1) and the protein target, with 60 training
and 20 test spectra across 700 wavelengths. Used with permission for this
demo.

## Beer extract

L. Nørgaard, A. Saudland, J. Wagner, J. P. Nielsen, L. Munck and
S. B. Engelsen (2000), *Interval partial least-squares regression (iPLS)*.
Source: [OHPL beer data](https://rdrr.io/cran/OHPL/man/beer.html),
distributed in the [OHPL package](https://cran.r-project.org/package=OHPL)
(GPL-3). The original extract is the target for 40 training and 20 test
spectra with 576 wavelengths from 1100 to 2250 nm.

## Anopheles oocyst

M. F. Maia, M. Kapulu, M. Muthui, M. G. Wagah, H. M. Fergusson, F. E. Dowell,
F. Baldini and L. Ranford-Cartwright (2018), [Replication data for malaria
infection detection in Anopheles gambiae](https://doi.org/10.7910/DVN/YD34OX),
Harvard Dataverse. [Study](https://doi.org/10.1186/s12936-019-2719-9)
and [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The classification target encodes absence (0) or presence (1) of oocysts.
The files contain 227 training and 106 test spectra at 2,151 wavelengths.
These counts refer to spectra. The source identifiers do not establish
the number of distinct mosquitoes.

## Meat species

[Meat, Time Series Classification](https://www.timeseriesclassification.com/description.php?Dataset=Meat).
The three classes are chicken (0), pork (1) and turkey (2). The demo uses
60 training scans and 60 test scans. The FTIR-ATR spectra are standardized
per scan. Used with permission for this demo.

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
