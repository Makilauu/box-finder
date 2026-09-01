# Box Finder App

Application to find the best packaging solutions adapted to your clients' products.

## Features

- Determination of the best packaging based on product dimensions
- Multi-product support with advanced placement algorithm
- 3D visualization of product placement in boxes
- Customizable database of available boxes
- Box export and import via CSV
- Sharing solutions with clients via a dedicated URL

## Latest Updates

- Improved multi-product placement algorithm with better stacking logic
- Enhanced box capacity calculation for different product orientations
- Fixed box instance calculation to correctly represent how many boxes are needed
- Removed redundant capacity information for multi-product scenarios
- English-only interface for better international usability
- Fixed various UI/UX issues for a smoother experience

## Technical Stack

- React (with TypeScript)
- Material UI for responsive user interface
- Three.js for interactive 3D visualization
- Local storage for box database management
- CSV import/export for data portability

## Installation

```bash
# Install dependencies
npm install

# Start the development server
npm start

# Build for production
npm run build
```

## Troubleshooting

If you're having trouble running scripts on Windows, run this command in PowerShell as administrator:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

This command temporarily bypasses script execution restrictions for the current PowerShell process.

## How to Use

### Box Management Tab

1. Add the boxes that are in your inventory
2. Specify dimensions (height, width, length) and unit (inches or centimeters)
3. Import or export boxes using CSV format

### Search Tab

1. Add the dimensions of the products to be packaged
2. Select allowed rotation options for each product
3. Click on "Find Best Packaging"

### Results Tab

1. Explore the different packaging options presented
2. View the 3D representation of product placement
3. Share solutions with your clients via the dedicated link

## Space Utilization Calculation

The application calculates space utilization as follows:
- Volume ratio between products and box, expressed as a percentage
- When multiple boxes are needed, utilization considers all boxes
- Accounts for partially filled boxes (when the last box isn't at full capacity)
- Provides accurate representation of real-world packaging efficiency

## Developer Information

### Project Structure

- `src/components`: React components
- `src/services`: Business logic services
- `src/types`: TypeScript type definitions
- `public`: Static assets

### Key Components

- `ProductInputForm`: Form for entering product dimensions
- `BoxManagement`: Interface for managing the box database
- `ResultsDisplay`: Display of packaging solutions
- `BoxVisualization`: 3D visualization of product placement

### Services

- `packagingCalculator.ts`: Core algorithms for calculating optimal packaging solutions
- `database.ts`: Database management service (using localStorage)

## Author

Built by Killian Borowiec, a supply chain manager who codes his own tools.
Box Finder is one of eight projects presented on
[killian.borowiec.ch](https://killian.borowiec.ch/), alongside customs
documentation, workshop reporting and packaging tools.

Live version: [boxfinder.borowiec.ch](https://boxfinder.borowiec.ch)

## License

Released under the [MIT License](LICENSE) — © 2026 Killian Borowiec.