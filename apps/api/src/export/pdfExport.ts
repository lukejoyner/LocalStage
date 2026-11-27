import PDFDocument from 'pdfkit';
import { getCableColor, routeOrthogonalConnections, type CableColorMap, type Project } from '@stageplot/shared';

interface PdfExportOptions {
  showNodeLabels?: boolean;
  minimumLaneSpacing?: number;
  lineWeight?: number;
  cableColors?: CableColorMap;
}

export function createStagePlotPdf(project: Project, options: PdfExportOptions = {}): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const showNodeLabels = options.showNodeLabels ?? true;
    const minimumLaneSpacing = options.minimumLaneSpacing ?? 12;
    const lineWeight = options.lineWeight ?? 1.5;
    const pdfLineWeight = lineWeight * (2 / 3);
    const document = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36, info: { Title: `${project.name} Stage Plot` } });
    const chunks: Buffer[] = [];
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    document.on('end', () => resolve(Buffer.concat(chunks)));
    document.on('error', reject);

    const drawHeader = (title: string) => {
      document.fillColor('#18202a').rect(36, 36, 760, 58).fill();
      document.fillColor('#ffffff').fontSize(20).text(title, 52, 50);
      document.fontSize(9).fillColor('#b9c6d3').text(`${project.venue || 'Venue TBD'}  |  ${project.date || 'Date TBD'}  |  ${project.client || 'Client TBD'}`, 52, 76);
      if (project.logoDataUrl?.startsWith('data:image/')) {
        try {
          const comma = project.logoDataUrl.indexOf(',');
          if (comma > 0) document.image(Buffer.from(project.logoDataUrl.slice(comma + 1), 'base64'), 726, 44, { fit: [52, 42], align: 'right', valign: 'center' });
        } catch {
          // Invalid user images should not invalidate the export.
        }
      }
    };

    drawHeader(project.name);

    const canvasTop = 112;
    const canvasLeft = 36;
    const canvasWidth = 760;
    const canvasHeight = 380;
    document.fillColor('#f8fafc').rect(canvasLeft, canvasTop, canvasWidth, canvasHeight).fill();
    document.strokeColor('#98a4b3').lineWidth(1).rect(canvasLeft, canvasTop, canvasWidth, canvasHeight).stroke();

    const connectorRatio = (equipment: typeof project.equipment[number], connectorId: string) => {
      const index = equipment.connectors.findIndex((connector) => connector.id === connectorId);
      if (index < 0 || equipment.connectors.length === 0) return 0.5;
      return (index + 1) / (equipment.connectors.length + 1);
    };

    const connectionRoutes = project.connections.flatMap((connection) => {
      const source = project.equipment.find((item) => item.id === connection.sourceEquipment);
      const destination = project.equipment.find((item) => item.id === connection.destinationEquipment);
      if (!source || !destination) return [];
      return [{
        id: connection.id,
        sourceX: source.positionX + source.width,
        sourceY: source.positionY + source.height * connectorRatio(source, connection.sourceConnector),
        targetX: destination.positionX,
        targetY: destination.positionY + destination.height * connectorRatio(destination, connection.destinationConnector)
      }];
    });
    const connectionPaths = routeOrthogonalConnections(
      connectionRoutes,
      project.equipment.map((item) => ({
        id: item.id,
        positionX: item.positionX,
        positionY: item.positionY,
        width: item.width,
        height: item.height
      })),
      minimumLaneSpacing
    );
    const unroutedConnections = connectionRoutes
      .filter((route) => !connectionPaths.get(route.id)?.length)
      .map((route) => route.id);
    if (unroutedConnections.length > 0) {
      throw new Error(`Could not route connections around equipment: ${unroutedConnections.join(', ')}.`);
    }
    const routePoints = [...connectionPaths.values()].flat();

    const plotItems = [
      ...project.equipment.map((item) => ({
        positionX: item.positionX,
        positionY: item.positionY,
        width: item.width,
        height: item.height
      })),
      ...project.areas.map((area) => ({
        positionX: area.positionX,
        positionY: area.positionY,
        width: area.width,
        height: area.height
      })),
      ...routePoints.map((point) => ({
        positionX: point.x,
        positionY: point.y,
        width: 0,
        height: 0
      }))
    ];
    const bounds = plotItems.reduce((result, item) => ({
      minX: Math.min(result.minX, item.positionX),
      minY: Math.min(result.minY, item.positionY),
      maxX: Math.max(result.maxX, item.positionX + item.width),
      maxY: Math.max(result.maxY, item.positionY + item.height)
    }), plotItems.length ? {
      minX: Number.POSITIVE_INFINITY,
      minY: Number.POSITIVE_INFINITY,
      maxX: Number.NEGATIVE_INFINITY,
      maxY: Number.NEGATIVE_INFINITY
    } : { minX: 0, minY: 0, maxX: 800, maxY: 500 });

    const contentWidth = Math.max(1, bounds.maxX - bounds.minX);
    const contentHeight = Math.max(1, bounds.maxY - bounds.minY);
    const padding = 15;
    const scale = Math.min(
      (canvasWidth - padding * 2) / contentWidth,
      (canvasHeight - padding * 2) / contentHeight
    );
    const renderedWidth = contentWidth * scale;
    const renderedHeight = contentHeight * scale;
    const offsetX = canvasLeft + padding + (canvasWidth - padding * 2 - renderedWidth) / 2;
    const offsetY = canvasTop + padding + (canvasHeight - padding * 2 - renderedHeight) / 2;
    const mapPoint = (positionX: number, positionY: number) => ({
      x: offsetX + (positionX - bounds.minX) * scale,
      y: offsetY + (positionY - bounds.minY) * scale
    });

    for (const area of project.areas) {
      const topLeft = mapPoint(area.positionX, area.positionY);
      const width = area.width * scale;
      const height = area.height * scale;
      document.save();
      document.lineWidth(1.5).strokeColor('#327e7b').fillColor('#45a29e').fillOpacity(0.06);
      if (area.lineStyle === 'dashed') document.dash(6, { space: 4 });
      document.roundedRect(topLeft.x, topLeft.y, width, height, 8).fillAndStroke();
      if (area.lineStyle === 'dashed') document.undash();
      document.restore();
      document.fillColor('#164e63').fontSize(Math.max(7, 9 * scale)).text(
        area.label || 'Area',
        topLeft.x + 8,
        topLeft.y + 6,
        { width: Math.max(1, width - 16), ellipsis: true }
      );
    }

    for (const connection of project.connections) {
      const route = connectionPaths.get(connection.id);
      if (!route?.length) continue;
      const mappedRoute = route.map((point) => mapPoint(point.x, point.y));
      const path = document.strokeColor(getCableColor(connection.cableType, options.cableColors))
        .lineWidth(pdfLineWeight)
        .moveTo(mappedRoute[0].x, mappedRoute[0].y);
      for (const point of mappedRoute.slice(1)) path.lineTo(point.x, point.y);
      path.stroke();
    }

    for (const item of project.equipment) {
      const topLeft = mapPoint(item.positionX, item.positionY);
      const x = topLeft.x;
      const y = topLeft.y;
      const width = item.width * scale;
      const height = item.height * scale;
      const colors: Record<string, string> = { Audio: '#164e63', Video: '#312e81', Lighting: '#7c2d12', Network: '#166534' };
      document.fillColor(colors[item.category] || '#475569').roundedRect(x, y, width, height, 4).fill();
      if (item.imageDataUrl?.startsWith('data:image/')) {
        try {
          const comma = item.imageDataUrl.indexOf(',');
          if (comma > 0) {
            const imageHeight = Math.max(8, height * 0.58);
            document.image(Buffer.from(item.imageDataUrl.slice(comma + 1), 'base64'), x + 4, y + 3, { fit: [Math.max(8, width - 8), imageHeight], align: 'center', valign: 'center' });
          }
        } catch {
          // Invalid uploaded images should not invalidate the export.
        }
      }
      document.fillColor('#ffffff').fontSize(Math.max(6, Math.min(9, width / 14))).text(item.name, x + 3, y + height - 12, { width: width - 6, align: 'center', ellipsis: true });

      item.connectors.forEach((connector, connectorIndex) => {
        const handleY = y + height * ((connectorIndex + 1) / (item.connectors.length + 1));
        if (connector.direction === 'input' || connector.direction === 'bidirectional') {
          document.fillColor('#d6a84b').circle(x, handleY, Math.max(2.5, 4 * scale)).fill();
          if (showNodeLabels) {
            document.fillColor('#7c2d12').fontSize(Math.max(5, 7 * scale)).text(
              `${connector.label} · ${connector.connectorType}`,
              Math.max(36, x - 58),
              handleY - 3,
              { width: Math.min(54, Math.max(20, x - 38)), align: 'right', ellipsis: true }
            );
          }
        }
        if (connector.direction === 'output' || connector.direction === 'bidirectional') {
          document.fillColor('#45a29e').circle(x + width, handleY, Math.max(2.5, 4 * scale)).fill();
          if (showNodeLabels) {
            document.fillColor('#166534').fontSize(Math.max(5, 7 * scale)).text(
              `${connector.label} · ${connector.connectorType}`,
              x + width + 6,
              handleY - 3,
              { width: Math.min(54, 796 - (x + width)), align: 'left', ellipsis: true }
            );
          }
        }
      });
    }

    document.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
    drawHeader(`${project.name} - Equipment Legend`);

    let y = 112;
    for (const item of project.equipment) {
      if (y > 510) {
        document.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
        drawHeader(`${project.name} - Equipment Legend`);
        y = 112;
      }
      document.fillColor('#1e293b').roundedRect(36, y, 760, 32, 3).fill();
      document.fillColor('#45a29e').fontSize(10).text(item.category, 48, y + 10, { width: 90 });
      document.fillColor('#ffffff').text(item.name, 138, y + 10, { width: 220 });
      document.fillColor('#cbd5e1').text(`${item.manufacturer} ${item.model}`.trim(), 358, y + 10, { width: 210 });
      document.fillColor('#94a3b8').text(`${item.connectors.length} connectors`, 680, y + 10, { width: 100, align: 'right' });
      y += 38;
    }

    document.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
    drawHeader(`${project.name} - Patch & Signal Flow`);

    const sortedPatches = [...project.patchEntries]
      .sort((a, b) => a.channelNumber.localeCompare(b.channelNumber, undefined, { numeric: true, sensitivity: 'base' }));
    let patchY = 112;
    document.fillColor('#334155').fontSize(9).text('PATCH #', 36, patchY, { width: 50 });
    document.text('FROM', 86, patchY, { width: 170 });
    document.text('TO', 256, patchY, { width: 170 });
    document.text('CABLE', 426, patchY, { width: 100 });
    document.text('SIGNAL', 526, patchY, { width: 100 });
    document.text('NOTES', 626, patchY, { width: 170 });
    patchY += 18;

    for (const [patchIndex, patch] of sortedPatches.entries()) {
      if (patchY > 520) {
        document.addPage({ size: 'A4', layout: 'landscape', margin: 36 });
        drawHeader(`${project.name} - Patch & Signal Flow`);
        patchY = 112;
      }
      document.fillColor(patchIndex % 2 === 0 ? '#f8fafc' : '#eef2f7').rect(36, patchY - 4, 760, 20).fill();
      document.fillColor('#1e293b').fontSize(8).text(patch.channelNumber, 36, patchY, { width: 50, ellipsis: true });
      document.text(patch.source, 86, patchY, { width: 170, ellipsis: true });
      document.text(patch.destination, 256, patchY, { width: 170, ellipsis: true });
      document.text(patch.cableType, 426, patchY, { width: 100, ellipsis: true });
      document.text(patch.signalType, 526, patchY, { width: 100, ellipsis: true });
      document.text(patch.notes, 626, patchY, { width: 170, ellipsis: true });
      patchY += 20;
    }

    if (sortedPatches.length === 0) {
      document.fillColor('#475569').fontSize(10).text('No patch entries.', 36, patchY);
    }

    document.end();
  });
}
