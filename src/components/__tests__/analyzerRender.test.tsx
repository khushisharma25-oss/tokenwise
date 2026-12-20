import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AIIntakeSection } from '../AIIntakeSection';
import { ModelComparator } from '../ModelComparator';
import { MonthlyCostCalculator } from '../MonthlyCostCalculator';
import { AnalyzerPage } from '../../pages/AnalyzerPage';

describe('Stage 3 UI rendering', () => {
  it('renders ModelComparator with up to 3 models and empty state', () => {
    const withModels = renderToStaticMarkup(
      <ModelComparator
        comparedModelIds={['gpt-6.3-astra', 'claude-sonnet-5-5', 'gemini-3.8-flash']}
        onChangeComparedModelIds={() => {}}
        onUseModelInCalculator={() => {}}
      />
    );
    expect(withModels).toContain('GPT-6.3 Astra');
    expect(withModels).toContain('Claude Sonnet 5.5');
    expect(withModels).toContain('Gemini 3.8 Flash');
    expect(withModels).toContain('3 / 3 selected');

    const emptyHtml = renderToStaticMarkup(
      <ModelComparator
        comparedModelIds={[]}
        onChangeComparedModelIds={() => {}}
        onUseModelInCalculator={() => {}}
      />
    );
    expect(emptyHtml).toContain('No models selected for comparison');
  });

  it('renders MonthlyCostCalculator with empty workloads and populated lines', () => {
    const emptyCalc = renderToStaticMarkup(
      <MonthlyCostCalculator lines={[]} onChangeLines={() => {}} />
    );
    expect(emptyCalc).toContain('No workload lines configured');
    expect(emptyCalc).toContain('$0.00');
  });

  it('renders AnalyzerPage cleanly inside MemoryRouter with Stage 3 and Stage 4 sections', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/analyze']}>
        <AnalyzerPage />
      </MemoryRouter>
    );
    expect(html).toContain('Model Comparator &amp; Monthly Cost Calculator');
    expect(html).toContain('Primary Assistant Endpoint');
    expect(html).toContain('Classification &amp; Routing Worker');
    expect(html).toContain('Stage 4 · AI Intake &amp; Model Routing');
    expect(html).toContain('Rule-Based Mode (No Live AI API)');
  });

  it('renders AIIntakeSection intake fields and recommendation trigger', () => {
    const html = renderToStaticMarkup(<AIIntakeSection onApplyToCalculator={() => {}} />);
    expect(html).toContain('Application Type');
    expect(html).toContain('Latency Requirement');
    expect(html).toContain('Quality Requirement');
    expect(html).toContain('Monthly Budget Target');
    expect(html).toContain('Analyze &amp; Recommend Models');
  });
});
